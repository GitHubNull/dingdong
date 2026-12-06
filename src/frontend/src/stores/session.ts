/**
 * 会话管理状态：分层配置草稿（用户级 / 项目级）、保存与清除、报文解析/差异/试算/导入导出封装。
 * 双作用域逻辑对齐 useScopedSettings：该层缺失时回退有效值作为草稿基线。
 */

import { computed, ref } from 'vue'

import type { ScopedSettingsDto, SettingsScope } from '@/services/api'
import { apiService } from '@/services/api'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import {
  defaultSessionConfig,
  normalizeSessionConfig,
  type SessionApplyResult,
  type SessionConfig,
  type SessionDiffResult,
  type SessionImportOutcome,
  type SessionParseResult,
  type SessionTabImportOutcome,
  type SessionTabKey
} from '@/services/api/sessionTypes'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'

const scope = ref<SettingsScope>('user')
const dto = ref<ScopedSettingsDto | null>(null)
const config = ref<SessionConfig>(defaultSessionConfig())
const savedSnapshot = ref(JSON.stringify(config.value))
const loading = ref(false)
const saving = ref(false)
const clearing = ref(false)
const loaded = ref(false)

const dirty = computed(() => JSON.stringify(config.value) !== savedSnapshot.value)
const projectOverride = computed(() => !!dto.value?.project)
const activeSession = computed(
  () => config.value.sessions.find((item) => item.active && item.enabled) ?? null
)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function adopt(next: ScopedSettingsDto): void {
  dto.value = next
  const level = scope.value === 'user' ? next.user : next.project
  const draft = normalizeSessionConfig(level ?? next.effective)
  config.value = draft
  savedSnapshot.value = JSON.stringify(draft)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    adopt(await apiService.getScopedSettings('session'))
    loaded.value = true
    const warnings = dto.value?.warnings ?? []
    if (warnings.length) toast.warning(warnings.join('；'))
  } catch (error) {
    toast.error(i18n.global.t('session.store.loadFailed', { message: messageOf(error) }))
  } finally {
    loading.value = false
  }
}

async function setScope(next: SettingsScope): Promise<void> {
  if (scope.value === next) return
  scope.value = next
  await load()
}

/** 首次使用时懒加载；已加载或加载中不重复请求。 */
async function ensureLoaded(): Promise<void> {
  if (loaded.value || loading.value) return
  await load()
}

async function save(): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  try {
    const payload = JSON.parse(JSON.stringify(config.value)) as SessionConfig
    adopt(await apiService.saveScopedSettings('session', scope.value, payload))
    notifyScopedSettingsChanged('session')
    toast.success(i18n.global.t('session.store.saved'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('session.store.saveFailed', { message: messageOf(error) }))
    return false
  } finally {
    saving.value = false
  }
}

async function clearProject(): Promise<boolean> {
  if (clearing.value) return false
  clearing.value = true
  try {
    adopt(await apiService.clearScopedProject('session'))
    notifyScopedSettingsChanged('session')
    toast.success(i18n.global.t('session.store.projectCleared'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('session.store.clearFailed', { message: messageOf(error) }))
    return false
  } finally {
    clearing.value = false
  }
}

/** 全局唯一激活；激活即启用，其余会话取消激活。 */
function setActive(id: string): void {
  for (const item of config.value.sessions) {
    item.active = item.id === id
    if (item.active) item.enabled = true
  }
}

function clearActive(): void {
  for (const item of config.value.sessions) item.active = false
}

function parseMessage(rawBase64: string): Promise<SessionParseResult> {
  return apiService.sessionParseMessage(rawBase64)
}

function diffMessage(sessionId: string, rawBase64: string): Promise<SessionDiffResult> {
  return apiService.sessionDiffMessage(sessionId, rawBase64)
}

function applyToRequest(
  sessionId: string,
  requestData: Record<string, unknown>
): Promise<SessionApplyResult> {
  return apiService.sessionApplyToRequest(sessionId, requestData)
}

function exportYaml(): Promise<string> {
  return apiService.sessionExportYaml()
}

async function importYaml(yaml: string, target: SettingsScope): Promise<SessionImportOutcome> {
  const outcome = await apiService.sessionImportYaml(yaml, target)
  await load()
  return outcome
}

function exportTabYaml(tab: SessionTabKey): Promise<string> {
  return apiService.sessionExportTabYaml(tab)
}

async function importTabYaml(
  tab: SessionTabKey,
  yaml: string,
  target: SettingsScope
): Promise<SessionTabImportOutcome> {
  const outcome = await apiService.sessionImportTabYaml(tab, yaml, target)
  await load()
  return outcome
}

export const sessionStore = {
  scope,
  dto,
  config,
  loading,
  saving,
  clearing,
  loaded,
  dirty,
  projectOverride,
  activeSession,
  newId,
  load,
  ensureLoaded,
  setScope,
  save,
  clearProject,
  setActive,
  clearActive,
  parseMessage,
  diffMessage,
  applyToRequest,
  exportYaml,
  importYaml,
  exportTabYaml,
  importTabYaml
}
