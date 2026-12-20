import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  PIPELINE_HISTORY_DEBOUNCE_MS,
  PIPELINE_HISTORY_LIMIT,
  createPipelineHistory
} from '@/stores/pipelineHistory'

describe('createPipelineHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('防抖窗口内的连续编辑合并为一步', () => {
    const history = createPipelineHistory()
    history.reset('A')
    history.schedule('B')
    vi.advanceTimersByTime(100)
    history.schedule('C')
    vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    expect(history.canUndo.value).toBe(true)
    expect(history.undo('C')).toBe('A')
    expect(history.canUndo.value).toBe(false)
    expect(history.redo('A')).toBe('C')
  })

  it('回到基线快照不产生历史', () => {
    const history = createPipelineHistory()
    history.reset('A')
    history.schedule('B')
    history.schedule('A')
    vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    expect(history.canUndo.value).toBe(false)
    expect(history.undo('A')).toBeNull()
  })

  it('撤销后新编辑清空重做栈', () => {
    const history = createPipelineHistory()
    history.reset('A')
    history.schedule('B')
    vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    expect(history.undo('B')).toBe('A')
    expect(history.canRedo.value).toBe(true)
    history.schedule('C')
    vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    expect(history.canRedo.value).toBe(false)
    expect(history.undo('C')).toBe('A')
  })

  it('待提交编辑在 undo 时先落栈', () => {
    const history = createPipelineHistory()
    history.reset('A')
    history.schedule('B')
    expect(history.canUndo.value).toBe(true)
    expect(history.undo('B')).toBe('A')
  })

  it('栈深不超过上限', () => {
    const history = createPipelineHistory()
    history.reset('0')
    for (let i = 1; i <= PIPELINE_HISTORY_LIMIT + 5; i += 1) {
      history.schedule(String(i))
      vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    }
    let steps = 0
    let current = String(PIPELINE_HISTORY_LIMIT + 5)
    for (let i = 0; i <= PIPELINE_HISTORY_LIMIT + 10; i += 1) {
      const previous = history.undo(current)
      if (previous === null) break
      current = previous
      steps += 1
    }
    expect(steps).toBe(PIPELINE_HISTORY_LIMIT)
  })

  it('reset 与 dispose 清理状态和定时器', () => {
    const history = createPipelineHistory()
    history.reset('A')
    history.schedule('B')
    history.dispose()
    vi.advanceTimersByTime(PIPELINE_HISTORY_DEBOUNCE_MS)
    expect(history.canUndo.value).toBe(true)
    history.reset('A')
    expect(history.canUndo.value).toBe(false)
    expect(history.canRedo.value).toBe(false)
  })
})
