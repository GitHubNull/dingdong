import { i18n } from '@/i18n'
import { ipcApiService } from '@/services/api'
import type { IntruderBaseRequest, IntruderRunConfig, PayloadKind } from '@/services/api'
import { MAX_ATTACK_REQUESTS, MAX_PAYLOAD_SET_SIZE, variantCount } from '@/services/api'
import { intruderStore } from '@/stores/intruder'
import { intruderTargetsStore } from '@/stores/intruderTargets'

import type { useIntruderState } from './useIntruderState'
import type { useIntruderSettings } from './useIntruderSettings'
import { estimateSetSize } from '@/components/intruder/payloadGenerators'

const PAYLOAD_KIND_KEYS: Record<PayloadKind, string> = {
  simpleList: 'intruder.kind.simpleList',
  numbers: 'intruder.kind.numbers',
  dates: 'intruder.kind.dates',
  bruteForcer: 'intruder.kind.bruteForcer',
  nullPayloads: 'intruder.kind.nullPayloads',
  caseModification: 'intruder.kind.caseModification',
  characterSubstitution: 'intruder.kind.characterSubstitution'
}

function newAttackId(): string {
  return `attack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function selectedTargetTitle(): string {
  const meta = intruderTargetsStore.selectedTarget.value?.meta
  if (!meta) return i18n.global.t('intruder.attackErr.unnamedTarget')
  return `${meta.method} ${meta.host}${meta.path}`
}

export function useIntruderAttack(
  state: ReturnType<typeof useIntruderState>,
  settings: ReturnType<typeof useIntruderSettings>
) {
  const t = i18n.global.t

  function validate(): string | null {
    if (intruderStore.running.value) return t('intruder.attackErr.running')
    if (!intruderTargetsStore.selectedTarget.value) return t('intruder.attackErr.noTarget')
    if (state.templateErrors.value.length) return state.templateErrors.value[0]
    if (state.positions.value.length === 0) return t('intruder.attackErr.noPositions')
    if (!state.baseRequest.value.url) return t('intruder.attackErr.noUrl')
    const sizes = state.payloadSets.value.map(estimateSetSize)
    if (sizes.some((size) => size === 0)) return t('intruder.attackErr.emptySet')
    const oversized = sizes.find((size) => size > MAX_PAYLOAD_SET_SIZE)
    if (oversized !== undefined) {
      return t('intruder.attackErr.setOverLimit', { max: MAX_PAYLOAD_SET_SIZE.toLocaleString() })
    }
    const total = variantCount(state.attackType.value, state.positions.value.length, sizes)
    if (total > MAX_ATTACK_REQUESTS) {
      return t('intruder.attackErr.totalOverLimit', { total: total.toLocaleString(), max: MAX_ATTACK_REQUESTS.toLocaleString() })
    }
    return null
  }

  async function start(): Promise<string | null> {
    const error = validate()
    if (error) return error
    const target = intruderTargetsStore.selectedTarget.value
    if (!target) return t('intruder.attackErr.noTarget')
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
        `${t(PAYLOAD_KIND_KEYS[set.kind])} × ${estimateSetSize(set).toLocaleString()}`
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
        (expression, index) => expression || t('intruder.attackErr.ruleFallback', { n: index + 1 })
      ),
      extractNames: settings.grep.value.extract.map((rule) => rule.name || t('intruder.attackErr.extractFallback')),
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
