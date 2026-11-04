import { ipcApiService } from '@/services/api'
import type { IntruderRunConfig } from '@/services/api'
import { MAX_ATTACK_REQUESTS, MAX_PAYLOAD_SET_SIZE, variantCount } from '@/services/api'
import { intruderStore } from '@/stores/intruder'

import type { useIntruderState } from './useIntruderState'
import type { useIntruderSettings } from './useIntruderSettings'
import { estimateSetSize } from '@/components/intruder/payloadGenerators'

function newAttackId(): string {
  return `attack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function useIntruderAttack(
  state: ReturnType<typeof useIntruderState>,
  settings: ReturnType<typeof useIntruderSettings>
) {
  function validate(): string | null {
    if (intruderStore.running.value) return '攻击正在进行中'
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
    const attackId = newAttackId()
    const config: IntruderRunConfig = {
      attackId,
      attackType: state.attackType.value,
      baseRequest: state.baseRequest.value,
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
    try {
      await ipcApiService.intruderRun(config)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      return message
    }
    intruderStore.begin(attackId, estimate)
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
