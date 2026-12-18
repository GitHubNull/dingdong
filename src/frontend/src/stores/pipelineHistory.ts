/**
 * 流水线配置级撤销/重做历史：快照为 JSON 字符串，连续编辑经防抖合并为一步，栈深上限 50。
 */

import { computed, ref, type ComputedRef } from 'vue'

export const PIPELINE_HISTORY_LIMIT = 50
export const PIPELINE_HISTORY_DEBOUNCE_MS = 400

export interface PipelineHistory {
  canUndo: ComputedRef<boolean>
  canRedo: ComputedRef<boolean>
  reset(snapshot: string): void
  schedule(snapshot: string): void
  flush(latest: string): void
  undo(current: string): string | null
  redo(current: string): string | null
  dispose(): void
}

export function createPipelineHistory(): PipelineHistory {
  const past = ref<string[]>([])
  const future = ref<string[]>([])
  const pendingBase = ref<string | null>(null)
  let lastCommitted = ''
  let timer: ReturnType<typeof setTimeout> | null = null

  const canUndo = computed(() => past.value.length > 0 || pendingBase.value !== null)
  const canRedo = computed(() => future.value.length > 0)

  function clearTimer(): void {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function commit(latest: string): void {
    clearTimer()
    const base = pendingBase.value
    pendingBase.value = null
    if (base === null || base === latest) {
      lastCommitted = latest
      return
    }
    past.value.push(base)
    if (past.value.length > PIPELINE_HISTORY_LIMIT) {
      past.value.splice(0, past.value.length - PIPELINE_HISTORY_LIMIT)
    }
    future.value = []
    lastCommitted = latest
  }

  function reset(snapshot: string): void {
    clearTimer()
    pendingBase.value = null
    lastCommitted = snapshot
    past.value = []
    future.value = []
  }

  function flush(latest: string): void {
    if (pendingBase.value === null) return
    if (latest === pendingBase.value) {
      clearTimer()
      pendingBase.value = null
      lastCommitted = latest
      return
    }
    commit(latest)
  }

  function schedule(snapshot: string): void {
    if (pendingBase.value !== null && snapshot === pendingBase.value) {
      clearTimer()
      pendingBase.value = null
      return
    }
    if (pendingBase.value === null) {
      if (snapshot === lastCommitted) return
      pendingBase.value = lastCommitted
    }
    clearTimer()
    timer = setTimeout(() => commit(snapshot), PIPELINE_HISTORY_DEBOUNCE_MS)
  }

  function undo(current: string): string | null {
    flush(current)
    const target = past.value.pop()
    if (target === undefined) return null
    future.value.push(current)
    lastCommitted = target
    return target
  }

  function redo(current: string): string | null {
    flush(current)
    const target = future.value.pop()
    if (target === undefined) return null
    past.value.push(current)
    lastCommitted = target
    return target
  }

  function dispose(): void {
    clearTimer()
  }

  return { canUndo, canRedo, reset, schedule, flush, undo, redo, dispose }
}
