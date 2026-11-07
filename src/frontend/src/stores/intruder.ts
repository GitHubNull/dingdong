import { computed, ref } from 'vue'

import { ipcApiService } from '@/services/api'
import type { IntruderFinishedPayload } from '@/services/api'

import { intruderRunsStore } from './intruderRuns'
import type { IntruderRun, RegisterRunInput } from './intruderRunModel'

/**
 * 入侵器运行态 + run 事件门面：全局单攻击；事件按 attackId 归属已注册 run。
 * run/报文仅内存，重启清空。
 */

const running = ref(false)
const paused = ref(false)
const autoPaused = ref(false)
const attackId = ref<string | null>(null)
const done = ref(0)
const total = ref(0)
const errorCount = ref(0)
const finishReason = ref<string | null>(null)

const activeRun = computed<IntruderRun | null>(() =>
  attackId.value ? intruderRunsStore.findRun(attackId.value) ?? null : null
)

let listenersRegistered = false

function ensureListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true
  ipcApiService.onIntruderProgress((payload) => {
    if (!payload || !intruderRunsStore.findRun(payload.attackId)) return
    intruderRunsStore.appendRows(payload.attackId, payload.results ?? [])
    intruderRunsStore.updateProgress(payload.attackId, payload.done, payload.total)
    if (payload.attackId !== attackId.value) return
    done.value = payload.done
    total.value = payload.total
    if ((payload.results ?? []).some((row) => row.autoPause)) {
      paused.value = true
      autoPaused.value = true
    }
  })
  ipcApiService.onIntruderFinished((payload: IntruderFinishedPayload) => {
    if (!payload || !intruderRunsStore.findRun(payload.attackId)) return
    intruderRunsStore.finishRun(
      payload.attackId,
      payload.reason,
      payload.total,
      payload.errorCount
    )
    if (payload.attackId !== attackId.value) return
    running.value = false
    paused.value = false
    autoPaused.value = false
    finishReason.value = payload.reason
    errorCount.value = payload.errorCount
    total.value = payload.total
  })
}

function begin(input: RegisterRunInput): IntruderRun {
  ensureListeners()
  const run = intruderRunsStore.registerRun(input)
  attackId.value = input.attackId
  running.value = true
  paused.value = false
  autoPaused.value = false
  done.value = 0
  total.value = input.total
  errorCount.value = 0
  finishReason.value = null
  intruderRunsStore.selectRun(input.attackId)
  return run
}

function failStart(failedAttackId: string): void {
  intruderRunsStore.discardRun(failedAttackId)
  if (attackId.value !== failedAttackId) return
  running.value = false
  paused.value = false
  autoPaused.value = false
  attackId.value = null
  finishReason.value = 'error'
}

function setPaused(value: boolean): void {
  paused.value = value
  if (!value) autoPaused.value = false
}

async function stop(): Promise<void> {
  if (!attackId.value) return
  await ipcApiService.intruderStop(attackId.value)
}

function clearRunsForTarget(targetId: string): boolean {
  return intruderRunsStore.clearRunsForTarget(targetId)
}

function dropRun(runId: string): boolean {
  return intruderRunsStore.removeRun(runId)
}

export const intruderStore = {
  ...intruderRunsStore,
  running,
  paused,
  autoPaused,
  attackId,
  activeRun,
  done,
  total,
  errorCount,
  finishReason,
  begin,
  failStart,
  setPaused,
  stop,
  clearRunsForTarget,
  dropRun
}
