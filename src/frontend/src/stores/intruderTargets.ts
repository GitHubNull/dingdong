import { i18n } from '@/i18n'
import { computed, ref, watch } from 'vue'

import type { AttackType, PayloadSetConfig, RequestItem, ResourcePool } from '@/services/api'
import { apiService } from '@/services/api'
import { toast } from '@/composables/useToast'
import { navigationStore } from '@/stores/navigation'
import { parseTemplate, renderTemplate } from '@/components/intruder/templateMarkers'

import {
  STORAGE_KEY,
  cloneDefaultSet,
  initialState,
  metaFromBase,
  targetKey,
  toBaseRequest
} from './intruderTargetModel'
import type { IntruderTarget, PersistedTargets } from './intruderTargetModel'
import { intruderRunsStore } from './intruderRuns'

export type { IntruderTarget, IntruderTargetMeta } from './intruderTargetModel'

/**
 * 攻击目标（模块级单例）：每个目标独立保存 § 模板 / 攻击类型 / payload 集。
 * 只持久化模板与瘦元数据，不存完整报文；资源池全局共享。
 */

const initial = initialState()

const targets = ref<IntruderTarget[]>(initial.targets)
const selectedTargetId = ref<string | null>(initial.selectedTargetId)
const resourcePool = ref<ResourcePool>(initial.resourcePool)
const selectedTarget = computed(
  () => targets.value.find((target) => target.id === selectedTargetId.value) ?? null
)

let quotaWarned = false

function tryWrite(state: PersistedTargets): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

function persist(): void {
  const state: PersistedTargets = {
    version: 1,
    selectedTargetId: selectedTargetId.value,
    resourcePool: resourcePool.value,
    targets: targets.value
  }
  if (tryWrite(state)) {
    quotaWarned = false
    return
  }
  const selectedOnly = state.targets.map((target) =>
    target.id === selectedTargetId.value ? target : { ...target, payloadSets: [] }
  )
  if (tryWrite({ ...state, targets: selectedOnly })) {
    if (!quotaWarned) toast.warning(i18n.global.t('intruder.targets.quotaSaveSelected'))
    quotaWarned = true
    return
  }
  const minimal = state.targets.map((target) => ({ ...target, payloadSets: [] }))
  if (tryWrite({ ...state, targets: minimal })) {
    if (!quotaWarned) toast.warning(i18n.global.t('intruder.targets.quotaTemplateOnly'))
    quotaWarned = true
    return
  }
  if (!quotaWarned) toast.error(i18n.global.t('intruder.targets.persistFail'))
  quotaWarned = true
}

watch([targets, selectedTargetId, resourcePool], persist, { deep: true })
persist()

function uniqueTargetId(request: RequestItem): string {
  const base = request.id !== undefined && request.id !== null && request.id !== ''
    ? `t-${request.id}`
    : `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  let id = base
  let suffix = 1
  while (targets.value.some((target) => target.id === id)) {
    id = `${base}-${suffix++}`
  }
  return id
}

async function enrich(request: RequestItem): Promise<RequestItem> {
  const needsDetail = !request.headers
    || (request.requestBody === undefined && request.requestBodyBase64 === undefined)
  if (!needsDetail || request.id === undefined || request.id === null) return request
  try {
    const detail = await apiService.getRequestDetail(request.id)
    return detail ? { ...request, ...detail } : request
  } catch {
    return request
  }
}

async function addTargets(requests: RequestItem[]): Promise<number> {
  if (!requests.length) return 0
  const known = new Set(
    targets.value
      .map((target) => target.requestId)
      .filter((id) => id !== undefined && id !== null && id !== '')
      .map((id) => `id:${id}`)
  )
  const existingByUrl = new Set(
    targets.value.filter((target) => target.requestId === undefined)
      .map((target) => `url:${target.meta.method}:${target.meta.url}`)
  )
  let existingSelected = false
  let added = 0
  let binarySkipped = false

  for (const request of requests) {
    const key = targetKey(request)
    if (known.has(key) || existingByUrl.has(key)) {
      const match = targets.value.find((target) =>
        target.requestId !== undefined
          ? `id:${target.requestId}` === key
          : `url:${target.meta.method}:${target.meta.url}` === key
      )
      if (match) {
        activateTarget(match.id)
        existingSelected = true
      }
      continue
    }
    const detail = await enrich(request)
    const { base, binaryBody } = toBaseRequest(detail)
    if (binaryBody) binarySkipped = true
    const target: IntruderTarget = {
      id: uniqueTargetId(request),
      requestId: request.id,
      meta: metaFromBase(base, detail),
      templateText: renderTemplate(base),
      attackType: 'sniper',
      payloadSets: [cloneDefaultSet()],
      createdAt: Date.now()
    }
    targets.value.push(target)
    known.add(key)
    activateTarget(target.id)
    added += 1
  }

  if (added > 0) {
    toast.success(i18n.global.t('intruder.targets.sentOk', { count: added }))
    if (binarySkipped) toast.warning(i18n.global.t('intruder.targets.binarySkipped'))
    navigationStore.openModule('intruder')
  } else if (existingSelected) {
    toast.info(i18n.global.t('intruder.targets.alreadyThere'))
    navigationStore.openModule('intruder')
  }
  return added
}

/** 选中目标并退出 run 快照模式；外部送入目标同样走这里。 */
function activateTarget(id: string | null): void {
  selectedTargetId.value = id
  intruderRunsStore.selectedRunId.value = null
  intruderRunsStore.selectAbs(null)
}

function removeTargets(ids: string[]): boolean {
  if (!ids.length) return false
  const runningTarget = intruderRunsStore.runs.value.some(
    (run) => ids.includes(run.targetId) && run.status === 'running'
  )
  if (runningTarget) return false
  const removing = new Set(ids)
  for (const id of ids) intruderRunsStore.clearRunsForTarget(id)
  targets.value = targets.value.filter((target) => !removing.has(target.id))
  if (selectedTargetId.value && removing.has(selectedTargetId.value)) {
    activateTarget(targets.value[0]?.id ?? null)
  }
  return true
}

function selectTarget(id: string | null): void {
  activateTarget(id)
}

function setTemplate(id: string, text: string): void {
  const target = targets.value.find((entry) => entry.id === id)
  if (!target) return
  target.templateText = text
  const derived = metaFromBase(parseTemplate(text).request)
  target.meta = {
    ...target.meta,
    method: derived.method,
    host: derived.host || target.meta.host,
    path: derived.path,
    url: derived.url || target.meta.url
  }
}

function setAttackType(id: string, attackType: AttackType): void {
  const target = targets.value.find((entry) => entry.id === id)
  if (target) target.attackType = attackType
}

function setPayloadSets(id: string, sets: PayloadSetConfig[]): void {
  const target = targets.value.find((entry) => entry.id === id)
  if (target) target.payloadSets = sets
}

export const intruderTargetsStore = {
  targets,
  selectedTargetId,
  selectedTarget,
  resourcePool,
  addTargets,
  removeTargets,
  selectTarget,
  setTemplate,
  setAttackType,
  setPayloadSets
}
