// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  getHighlightsState: vi.fn<[], Promise<unknown | null>>(() => Promise.resolve(null)),
  saveHighlightsState: vi.fn<[unknown], Promise<void>>(() => Promise.resolve()),
  flushHandlers: [] as Array<() => Promise<void> | void>
}))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    getHighlightsState: mocks.getHighlightsState,
    saveHighlightsState: mocks.saveHighlightsState
  }
}))

vi.mock('@/stores/project', () => ({
  registerProjectFlush: (h: () => Promise<void> | void) => {
    mocks.flushHandlers.push(h)
    return () => undefined
  },
  projectStore: { info: { value: null } }
}))

import {
  getHighlightMarks,
  initMessageHighlights,
  loadHighlightMarks,
  resetMessageHighlightsForTest,
  setHighlightSideMarks
} from '@/stores/messageHighlights'

describe('messageHighlights store', () => {
  beforeEach(() => {
    resetMessageHighlightsForTest()
    mocks.getHighlightsState.mockClear()
    mocks.saveHighlightsState.mockClear()
    mocks.flushHandlers.length = 0
  })

  it('keeps session marks in memory across reads (module-switch survival)', async () => {
    await initAndLoad()
    setHighlightSideMarks('history:2', 'response', [
      { start: 10, end: 20, color: 'red', view: 'raw' }
    ])
    expect(getHighlightMarks('history:2').response).toHaveLength(1)
    expect(getHighlightMarks('history:2').response[0]).toMatchObject({ start: 10, end: 20, view: 'raw' })
    expect(getHighlightMarks('history:2').request).toEqual([])
    expect(getHighlightMarks('history:9').response).toEqual([])
  })

  it('persists only persist-tagged marks (debounced), stripped of the persist flag but keeping view', async () => {
    vi.useFakeTimers()
    try {
      await initAndLoad()
      setHighlightSideMarks('history:2', 'response', [
        { start: 10, end: 20, color: 'red', view: 'raw', persist: true },
        { start: 30, end: 40, color: 'blue', view: 'pretty' }
      ])
      await vi.advanceTimersByTimeAsync(1000)
      expect(mocks.saveHighlightsState).toHaveBeenCalledTimes(1)
      expect(lastSavedPayload()).toEqual({
        'history:2': { response: [{ start: 10, end: 20, color: 'red', view: 'raw' }] }
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('restores persisted marks with persist=true and merges with session marks without duplicates', async () => {
    mocks.getHighlightsState.mockResolvedValueOnce({
      'history:2': { response: [{ start: 10, end: 20, color: 'red', view: 'raw' }] }
    })
    await initAndLoad()
    // 已恢复的永久标记
    expect(getHighlightMarks('history:2').response).toEqual([
      { start: 10, end: 20, color: 'red', view: 'raw', persist: true }
    ])
    // 用户再加一条一次性标记后整侧回写（含永久标记），重新加载不重复
    setHighlightSideMarks('history:2', 'response', [
      { start: 10, end: 20, color: 'red', view: 'raw', persist: true },
      { start: 50, end: 60, color: 'blue', view: 'raw' }
    ])
    await loadHighlightMarks()
    // 二次加载数据源相同（mock 只 resolve 了一次，此后为 null）→ 不重复
    expect(getHighlightMarks('history:2').response).toHaveLength(2)
  })

  it('flushes permanent marks through the project flush hook', async () => {
    await initAndLoad()
    setHighlightSideMarks('repeater:3', 'request', [
      { start: 0, end: 4, color: 'green', persist: true }
    ])
    expect(mocks.flushHandlers).toHaveLength(1)
    await mocks.flushHandlers[0]()
    expect(lastSavedPayload()).toEqual({
      'repeater:3': { request: [{ start: 0, end: 4, color: 'green' }] }
    })
  })

  function lastSavedPayload(): unknown {
    const calls = mocks.saveHighlightsState.mock.calls as unknown as unknown[][]
    return calls[calls.length - 1]?.[0]
  }

  async function initAndLoad(): Promise<void> {
    initMessageHighlights()
    // init 内部异步加载，直接再 await 一次显式加载确保 loaded 置位
    await loadHighlightMarks()
    // init 的 loading  promise 结束后 loaded=true；模拟其完成
    await Promise.resolve()
    await Promise.resolve()
  }
})
