import { ref } from 'vue'

import { ipcApiService } from '@/services/api'
import type { IntruderFinishedPayload, IntruderResultRow } from '@/services/api'
import { MAX_RESULT_ROWS } from '@/services/api'

/**
 * 入侵器攻击状态（内存态，关应用即丢）。
 * 事件订阅仅注册一次，按 attackId 过滤归属当前攻击。
 */

const results = ref<IntruderResultRow[]>([])
const running = ref(false)
const paused = ref(false)
const autoPaused = ref(false)
const attackId = ref<string | null>(null)
const done = ref(0)
const total = ref(0)
const errorCount = ref(0)
const finishReason = ref<string | null>(null)

let listenersRegistered = false

function ensureListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true
  ipcApiService.onIntruderProgress((payload) => {
    if (!payload || payload.attackId !== attackId.value) return
    done.value = payload.done
    total.value = payload.total
    appendResults(payload.results ?? [])
    // auto-pause 命中行：后端已挂起攻击，前端同步暂停态
    if ((payload.results ?? []).some((row) => row.autoPause)) {
      paused.value = true
      autoPaused.value = true
    }
  })
  ipcApiService.onIntruderFinished((payload: IntruderFinishedPayload) => {
    if (!payload || payload.attackId !== attackId.value) return
    running.value = false
    paused.value = false
    autoPaused.value = false
    finishReason.value = payload.reason
    errorCount.value = payload.errorCount
    total.value = payload.total
  })
}

function appendResults(rows: IntruderResultRow[]): void {
  if (!rows.length) return
  const merged = [...results.value, ...rows]
  results.value =
    merged.length > MAX_RESULT_ROWS ? merged.slice(merged.length - MAX_RESULT_ROWS) : merged
}

function begin(id: string, estimateTotal: number): void {
  ensureListeners()
  attackId.value = id
  results.value = []
  done.value = 0
  total.value = estimateTotal
  errorCount.value = 0
  finishReason.value = null
  running.value = true
  paused.value = false
  autoPaused.value = false
}

function setPaused(value: boolean): void {
  paused.value = value
  if (!value) autoPaused.value = false
}

async function stop(): Promise<void> {
  if (!attackId.value) return
  await ipcApiService.intruderStop(attackId.value)
}

function clearResults(): void {
  results.value = []
  done.value = 0
  errorCount.value = 0
  finishReason.value = null
}

export const intruderStore = {
  results,
  running,
  paused,
  autoPaused,
  attackId,
  done,
  total,
  errorCount,
  finishReason,
  begin,
  setPaused,
  stop,
  clearResults
}
