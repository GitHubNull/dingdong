import { computed, ref } from 'vue'

import type { MockConfig, MockRule, RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { defaultMockConfig } from '@/services/api/mockTypes'
import { bytesToBase64 } from '@/utils/encoding'

const MAX_PREFILL = 20
const STRIPPED_HEADERS = new Set(['content-length', 'transfer-encoding', 'content-encoding'])

const config = ref<MockConfig>(defaultMockConfig())
const savedSnapshot = ref(JSON.stringify(config.value))
const selectedId = ref<string | null>(null)
const query = ref('')
const loading = ref(false)
const saving = ref(false)
const loaded = ref(false)

const dirty = computed(() => JSON.stringify(config.value) !== savedSnapshot.value)
const selectedRule = computed(
  () => config.value.rules.find((rule) => rule.id === selectedId.value) ?? null
)
const filteredRules = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return config.value.rules
  return config.value.rules.filter((rule) =>
    [rule.name, rule.method, rule.pattern, rule.matchType].some((value) =>
      value.toLowerCase().includes(keyword)
    )
  )
})

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function adopt(next: MockConfig): void {
  config.value = next
  savedSnapshot.value = JSON.stringify(next)
  if (!next.rules.some((rule) => rule.id === selectedId.value)) {
    selectedId.value = next.rules[0]?.id ?? null
  }
}

async function load(): Promise<void> {
  loading.value = true
  try {
    adopt(await apiService.getMockConfig())
    loaded.value = true
  } catch (error) {
    toast.error(messageOf(error))
  } finally {
    loading.value = false
  }
}

function select(id: string | null): void {
  selectedId.value = id
}

function addRule(): MockRule {
  const rule: MockRule = {
    id: newId(),
    name: i18n.global.t('mock.rules.defaultName', { index: config.value.rules.length + 1 }),
    enabled: true,
    priority: config.value.rules.length,
    method: '',
    matchType: 'equals',
    pattern: '',
    response: {
      type: 'static',
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      bodyBase64: '',
      delayMs: 0
    }
  }
  config.value.rules.push(rule)
  selectedId.value = rule.id
  return rule
}

function removeRule(id: string): void {
  const index = config.value.rules.findIndex((rule) => rule.id === id)
  if (index < 0) return
  config.value.rules.splice(index, 1)
  if (selectedId.value === id) {
    selectedId.value = config.value.rules[index]?.id ?? config.value.rules[index - 1]?.id ?? null
  }
}

function replaceRule(rule: MockRule): void {
  const index = config.value.rules.findIndex((item) => item.id === rule.id)
  if (index < 0) return
  config.value.rules[index] = rule
}

function setEnabled(enabled: boolean): void {
  config.value.enabled = enabled
}

async function save(): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  try {
    adopt(await apiService.saveMockConfig(config.value))
    toast.success(i18n.global.t('mock.toast.saved'))
    return true
  } catch (error) {
    toast.error(messageOf(error))
    return false
  } finally {
    saving.value = false
  }
}

function exportJson(): string {
  return JSON.stringify(config.value, null, 2)
}

async function importJson(text: string): Promise<boolean> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    toast.error(i18n.global.t('mock.toast.invalidJson', { msg: messageOf(error) }))
    return false
  }
  const rules = Array.isArray((parsed as MockConfig)?.rules) ? (parsed as MockConfig).rules : null
  if (!rules) {
    toast.error(i18n.global.t('mock.toast.invalidJson', { msg: 'rules' }))
    return false
  }
  config.value = { ...config.value, ...(parsed as MockConfig), rules }
  config.value.rules.forEach((rule) => {
    if (!rule.id) rule.id = newId()
  })
  selectedId.value = config.value.rules[0]?.id ?? null
  return save()
}

function staticResponseOf(request: RequestItem) {
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(request.responseHeaders ?? {})) {
    if (!STRIPPED_HEADERS.has(name.toLowerCase())) headers[name] = value
  }
  if (!Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) {
    const contentType = request.contentType?.trim()
    if (contentType) headers['Content-Type'] = contentType
  }
  const bodyBase64 = request.responseBodyBase64
    ?? bytesToBase64(new TextEncoder().encode(request.responseBody ?? ''))
  return {
    type: 'static' as const,
    status: request.statusCode || 200,
    headers,
    bodyBase64,
    delayMs: 0
  }
}

async function prefillFromRequests(requests: RequestItem[]): Promise<number> {
  if (!requests.length) return 0
  let available = config.value.maxRules - config.value.rules.length
  if (available <= 0) {
    toast.error(i18n.global.t('mock.toast.ruleLimit', { limit: config.value.maxRules }))
    return 0
  }
  let added = 0
  let firstId: string | null = null
  const picked = requests.slice(0, Math.min(MAX_PREFILL, available))
  for (const request of picked) {
    const detail = await enrich(request)
    const rule: MockRule = {
      id: newId(),
      name: truncate(`${detail.method} ${detail.path || detail.url}`),
      enabled: true,
      priority: config.value.rules.length,
      method: detail.method ?? '',
      matchType: 'equals',
      pattern: detail.url,
      response: staticResponseOf(detail)
    }
    config.value.rules.push(rule)
    firstId ??= rule.id
    added += 1
    available -= 1
  }
  if (added > 0) {
    selectedId.value = firstId
    moduleFlash.notifyModuleSent('mock')
    navigationStore.openModule('mock')
    toast.success(i18n.global.t('mock.toast.prefilled', { count: added }))
    if (requests.length > added) {
      toast.info(i18n.global.t('mock.toast.prefillCapped', { count: added }))
    }
  }
  return added
}

async function enrich(request: RequestItem): Promise<RequestItem> {
  // 列表 DTO 的 responseHeaders 恒为空对象、responseBody 恒为空串；详情才带响应正文/头。
  const hasResponsePayload = Object.keys(request.responseHeaders ?? {}).length > 0
    || Boolean(request.responseBody)
    || Boolean(request.responseBodyBase64)
  if (hasResponsePayload) return request
  try {
    const detail = await apiService.getRequestDetail(request.id)
    return detail ? { ...request, ...detail } : request
  } catch {
    return request
  }
}

function truncate(text: string): string {
  const value = text.trim()
  return value.length > 60 ? `${value.slice(0, 57)}...` : value
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const mockStore = {
  config,
  dirty,
  loading,
  saving,
  loaded,
  query,
  selectedId,
  selectedRule,
  filteredRules,
  load,
  select,
  addRule,
  removeRule,
  replaceRule,
  setEnabled,
  save,
  exportJson,
  importJson,
  prefillFromRequests
}
