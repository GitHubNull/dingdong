import { computed, markRaw, ref, shallowRef, triggerRef } from 'vue'

import type { IntruderResultRow } from '@/services/api'
import { MAX_RESULT_ROWS } from '@/services/api'

import { createRun, type IntruderRun, type RegisterRunInput } from './intruderRunModel'

/**
 * 攻击运行（run）+ 报文平铺存储：run 元数据常驻，报文受 5000 行/32M 字符双预算裁剪。
 * 目标 → run（每次攻击配置）→ 报文；报文只在弹窗中查看。
 */

export const MAX_RESULT_CHARS = 32 * 1024 * 1024

const rows = shallowRef<IntruderResultRow[]>([])
const rowRunIds = shallowRef<string[]>([])
const runs = ref<IntruderRun[]>([])
const absoluteBase = ref(0)
const selectedRunId = ref<string | null>(null)
const selectedAbs = ref<number | null>(null)

let nextAbs = 0
let totalChars = 0
/** 每目标运行序号：删除后不回收，避免历史记录编号跳回。 */
const runNoCounters = new Map<string, number>()

function rowChars(row: IntruderResultRow): number {
  return (row.requestBase64?.length ?? 0) + (row.responseBodyBase64?.length ?? 0)
}

function findRun(attackId: string): IntruderRun | undefined {
  return runs.value.find((run) => run.attackId === attackId)
}

/** 选中目标的攻击记录，最新一次在前。 */
function runsForTarget(targetId: string | null): IntruderRun[] {
  if (!targetId) return []
  return runs.value
    .filter((run) => run.targetId === targetId)
    .sort((left, right) => right.runNo - left.runNo)
}

/** 某次 run 在全局 rows 中的下标。 */
function runIndices(attackId: string): number[] {
  const indices: number[] = []
  const ids = rowRunIds.value
  for (let index = 0; index < ids.length; index++) {
    if (ids[index] === attackId) indices.push(index)
  }
  return indices
}

function registerRun(input: RegisterRunInput): IntruderRun {
  const runNo = (runNoCounters.get(input.targetId) ?? 0) + 1
  runNoCounters.set(input.targetId, runNo)
  const run = createRun(input, runNo, nextAbs)
  runs.value.push(run)
  return run
}

function trim(): void {
  const list = rows.value
  let drop = 0
  let droppedChars = 0
  while (list.length - drop > 1) {
    const remaining = list.length - drop
    if (remaining <= MAX_RESULT_ROWS && totalChars - droppedChars <= MAX_RESULT_CHARS) break
    droppedChars += rowChars(list[drop])
    drop += 1
  }
  if (!drop) return
  const droppedRunIds = rowRunIds.value.slice(0, drop)
  list.splice(0, drop)
  rowRunIds.value.splice(0, drop)
  totalChars -= droppedChars
  absoluteBase.value += drop
  const base = absoluteBase.value
  const trimmedByRun = new Map<string, number>()
  for (const attackId of droppedRunIds) {
    trimmedByRun.set(attackId, (trimmedByRun.get(attackId) ?? 0) + 1)
  }
  for (const run of runs.value) {
    const trimmed = trimmedByRun.get(run.attackId) ?? 0
    if (trimmed > 0) {
      run.trimmedCount += trimmed
      run.rowCount = Math.max(0, run.rowCount - trimmed)
    }
    if (run.startAbs < base) run.startAbs = base
  }
  if (selectedAbs.value !== null && selectedAbs.value < base) selectedAbs.value = null
  triggerRef(rows)
  triggerRef(rowRunIds)
}

function appendRows(attackId: string, incoming: IntruderResultRow[]): void {
  const run = findRun(attackId)
  if (!run || !incoming.length) return
  for (const row of incoming) {
    rows.value.push(markRaw(row))
    rowRunIds.value.push(attackId)
    totalChars += rowChars(row)
  }
  run.rowCount += incoming.length
  nextAbs += incoming.length
  if (selectedRunId.value === attackId && selectedAbs.value === null) {
    selectedAbs.value = absoluteBase.value + rows.value.length - 1
  }
  triggerRef(rows)
  triggerRef(rowRunIds)
  trim()
}

function updateProgress(attackId: string, done: number, total: number): void {
  const run = findRun(attackId)
  if (!run) return
  run.done = done
  run.total = total
}

function finishRun(
  attackId: string,
  reason: 'completed' | 'stopped' | 'error' | 'cancelled',
  total: number,
  errorCount: number
): void {
  const run = findRun(attackId)
  if (!run) return
  run.status =
    reason === 'completed' ? 'completed' : reason === 'stopped' || reason === 'cancelled' ? 'stopped' : 'error'
  run.finishReason = reason
  run.finishedAt = Date.now()
  run.total = total
  run.errorCount = errorCount
  if (run.done > total) run.done = total
}

/** 重新计算绝对序号与各 run 区间（删除 run/清空后调用；行已按 run 顺序追加）。 */
function recomputeIntervals(): void {
  absoluteBase.value = 0
  nextAbs = 0
  totalChars = 0
  const counts = new Map<string, number>()
  for (let index = 0; index < rows.value.length; index++) {
    totalChars += rowChars(rows.value[index])
    const attackId = rowRunIds.value[index]
    counts.set(attackId, (counts.get(attackId) ?? 0) + 1)
  }
  for (const run of runs.value) {
    run.startAbs = nextAbs
    run.rowCount = counts.get(run.attackId) ?? 0
    nextAbs += run.rowCount
  }
}

function removeRun(attackId: string, force = false): boolean {
  const run = findRun(attackId)
  if (!run) return false
  if (!force && run.status === 'running') return false
  runs.value = runs.value.filter((entry) => entry.attackId !== attackId)
  const keepRows: IntruderResultRow[] = []
  const keepIds: string[] = []
  for (let index = 0; index < rows.value.length; index++) {
    if (rowRunIds.value[index] === attackId) continue
    keepRows.push(rows.value[index])
    keepIds.push(rowRunIds.value[index])
  }
  rows.value = keepRows
  rowRunIds.value = keepIds
  recomputeIntervals()
  if (selectedRunId.value === attackId) selectedRunId.value = null
  selectedAbs.value = null
  triggerRef(rows)
  triggerRef(rowRunIds)
  return true
}

/** 启动失败的 run 直接丢弃（不受运行中保护）。 */
function discardRun(attackId: string): void {
  removeRun(attackId, true)
}

/** 清空选中目标的已结束运行；该目标有运行中 run 时拒绝。 */
function clearRunsForTarget(targetId: string): boolean {
  if (runs.value.some((run) => run.targetId === targetId && run.status === 'running')) {
    return false
  }
  const removing = new Set(
    runs.value.filter((run) => run.targetId === targetId).map((run) => run.attackId)
  )
  if (!removing.size) return true
  runs.value = runs.value.filter((run) => !removing.has(run.attackId))
  const keepRows: IntruderResultRow[] = []
  const keepIds: string[] = []
  for (let index = 0; index < rows.value.length; index++) {
    if (removing.has(rowRunIds.value[index])) continue
    keepRows.push(rows.value[index])
    keepIds.push(rowRunIds.value[index])
  }
  rows.value = keepRows
  rowRunIds.value = keepIds
  recomputeIntervals()
  if (selectedRunId.value && removing.has(selectedRunId.value)) selectedRunId.value = null
  selectedAbs.value = null
  triggerRef(rows)
  triggerRef(rowRunIds)
  return true
}

function clearAll(): void {
  rows.value = []
  rowRunIds.value = []
  runs.value = []
  absoluteBase.value = 0
  selectedRunId.value = null
  selectedAbs.value = null
  nextAbs = 0
  totalChars = 0
  runNoCounters.clear()
  triggerRef(rows)
  triggerRef(rowRunIds)
}

function selectRun(runId: string | null): void {
  selectedRunId.value = runId
  if (runId) {
    selectLatestInRun(runId)
  } else {
    selectedAbs.value = null
  }
}

function selectLatestInRun(runId: string): void {
  const indices = runIndices(runId)
  selectedAbs.value = indices.length
    ? absoluteBase.value + indices[indices.length - 1]
    : null
}

function selectAbs(abs: number | null): void {
  selectedAbs.value = abs
}

const selectedRun = computed<IntruderRun | null>(() =>
  selectedRunId.value ? findRun(selectedRunId.value) ?? null : null
)

const selectedRow = computed<IntruderResultRow | null>(() => {
  if (selectedAbs.value === null) return null
  const index = selectedAbs.value - absoluteBase.value
  return index >= 0 && index < rows.value.length ? rows.value[index] : null
})

export const intruderRunsStore = {
  rows,
  runs,
  absoluteBase,
  selectedRunId,
  selectedRun,
  selectedAbs,
  selectedRow,
  findRun,
  runsForTarget,
  runIndices,
  registerRun,
  appendRows,
  updateProgress,
  finishRun,
  removeRun,
  discardRun,
  clearRunsForTarget,
  clearAll,
  selectRun,
  selectLatestInRun,
  selectAbs
}
