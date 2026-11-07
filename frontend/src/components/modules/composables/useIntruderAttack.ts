import { ipcApiService } from '@/services/api'
import type { IntruderBaseRequest, IntruderRunConfig, PayloadKind } from '@/services/api'
import { MAX_ATTACK_REQUESTS, MAX_PAYLOAD_SET_SIZE, variantCount } from '@/services/api'
import { intruderStore } from '@/stores/intruder'
import { intruderTargetsStore } from '@/stores/intruderTargets'

import type { useIntruderState } from './useIntruderState'
import type { useIntruderSettings } from './useIntruderSettings'
import { estimateSetSize } from '@/components/intruder/payloadGenerators'

const PAYLOAD_KIND_LABELS: Record<PayloadKind, string> = {
  simpleList: 'Simple list',
  numbers: 'Numbers',
  dates: 'Dates',
  bruteForcer: 'Brute forcer',
  nullPayloads: 'Null payloads',
  caseModification: 'Case modification',
  characterSubstitution: 'Character substitution'
}

function newAttackId(): string {
  return `attack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function selectedTargetTitle(): string {
  const meta = intruderTargetsStore.selectedTarget.value?.meta
  if (!meta) return '未命名目标'
  return `${meta.method} ${meta.host}${meta.path}`
}

export function useIntruderAttack(
  state: ReturnType<typeof useIntruderState>,
  settings: ReturnType<typeof useIntruderSettings>
) {
  function validate(): string | null {
    if (intruderStore.running.value) return '攻击正在进行中'
    if (!intruderTargetsStore.selectedTarget.value) return '请先选择攻击目标'
    if (state.templateErrors.value.length) return state.templateErrors.value[0]
    if (state.positions.value.length === 0) return '请先用 § 标记至少一个位置'
    if (!state.baseRequest.value.url) return '请求模板缺少 URL'
    const sizes = state.payloadSets.value.map(estimateSetSize)
    if (sizes.some((size) => size === 0)) return '存在空的 payload 集'
    const oversized = sizes.find((size) => size > MAX_PAYLOAD_SET_SIZE)
    if (oversized !== undefined) {
      return `payload 集超过上限 ${MAX_PAYLOAD_SET_SIZE.toLocaleString()} 条`
    }
    const total = variantCount(state.attackType.value, state.positions.value.length, sizes)
    if (total > MAX_ATTACK_REQUESTS) {
      return `预计请求数 ${total.toLocaleString()} 超过上限 ${MAX_ATTACK_REQUESTS.toLocaleString()}`
    }
    return null
  }

  async function start(): Promise<string | null> {
    const error = validate()
    if (error) return error
    const target = intruderTargetsStore.selectedTarget.value
    if (!target) return '请先选择攻击目标'
    const attackId = newAttackId()
    const config: IntruderRunConfig = {
      attackId,
      attackType: state.attackType.value,
      baseRequest: state.baseRequest.value,
      templateText: state.cleanTemplate.value,
      positions: state.positions.value,
      payloadSets: state.payloadSets.value,
      resourcePool: state.resourcePool.value,
      grep: settings.grep.value,
      requestHeaders: settings.requestHeaders.value,
      errorHandling: settings.errorHandling.value,
      attackResults: settings.attackResults.value,
      autoPause: settings.autoPause.value,
      grepPayloads: settings.grepPayloads.value,
      redirects: settings.redirects.value,
      http: settings.http.value
    }
    const estimate =
      variantCount(
        state.attackType.value,
        state.positions.value.length,
        state.payloadSets.value.map(estimateSetSize)
      ) + (settings.attackResults.value.baseline ? 1 : 0)
    const snapshot = JSON.parse(JSON.stringify(state.baseRequest.value)) as IntruderBaseRequest
    const payloadSummaries = state.payloadSets.value.map(
      (set) =>
        `${PAYLOAD_KIND_LABELS[set.kind] ?? set.kind} × ${estimateSetSize(set).toLocaleString()}`
    )
    // 先注册 run 再发 IPC，保证 progress 事件不会早于 run 存在
    intruderStore.begin({
      attackId,
      targetId: target.id,
      targetTitle: selectedTargetTitle(),
      templateText: state.templateText.value,
      attackType: state.attackType.value,
      positionCount: state.positions.value.length,
      payloadSummaries,
      matchNames: settings.grep.value.match.map(
        (expression, index) => expression || `规则 ${index + 1}`
      ),
      extractNames: settings.grep.value.extract.map((rule) => rule.name || '提取'),
      showPayloadHits: settings.grepPayloads.value.enabled,
      total: estimate,
      storeRequests: settings.attackResults.value.storeRequests,
      storeResponses: settings.attackResults.value.storeResponses,
      baseline: settings.attackResults.value.baseline,
      baseRequest: snapshot
    })
    try {
      await ipcApiService.intruderRun(config)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      intruderStore.failStart(attackId)
      return message
    }
    return null
  }

  async function pause(): Promise<void> {
    if (!intruderStore.attackId.value) return
    await ipcApiService.intruderPause(intruderStore.attackId.value)
    intruderStore.setPaused(true)
  }

  async function resume(): Promise<void> {
    if (!intruderStore.attackId.value) return
    await ipcApiService.intruderResume(intruderStore.attackId.value)
    intruderStore.setPaused(false)
  }

  async function stop(): Promise<void> {
    await intruderStore.stop()
  }

  return { validate, start, pause, resume, stop }
}
