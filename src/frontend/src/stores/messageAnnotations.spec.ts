// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  getHighlightsState: vi.fn<[], Promise<unknown | null>>(() => Promise.resolve(null)),
  saveHighlightsState: vi.fn<[unknown], Promise<void>>(() => Promise.resolve()),
  getBookmarksState: vi.fn<[], Promise<unknown | null>>(() => Promise.resolve(null)),
  saveBookmarksState: vi.fn<[unknown], Promise<void>>(() => Promise.resolve()),
  flushHandlers: [] as Array<() => Promise<void> | void>
}))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    getHighlightsState: mocks.getHighlightsState,
    saveHighlightsState: mocks.saveHighlightsState,
    getBookmarksState: mocks.getBookmarksState,
    saveBookmarksState: mocks.saveBookmarksState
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
  getBookmarkMarks,
  getHighlightMarks,
  initMessageAnnotations,
  loadAnnotationMarks,
  resetMessageAnnotationsForTest,
  setBookmarkSideMarks,
  setHighlightSideMarks
} from '@/stores/messageAnnotations'

describe('messageAnnotations store', () => {
  beforeEach(() => {
    resetMessageAnnotationsForTest()
    mocks.getHighlightsState.mockClear()
    mocks.saveHighlightsState.mockClear()
    mocks.getBookmarksState.mockClear()
    mocks.saveBookmarksState.mockClear()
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

  it('persists only persist-tagged highlights (debounced), stripped of the persist flag but keeping view', async () => {
    vi.useFakeTimers()
    try {
      await initAndLoad()
      setHighlightSideMarks('history:2', 'response', [
        { start: 10, end: 20, color: 'red', view: 'raw', persist: true },
        { start: 30, end: 40, color: 'blue', view: 'pretty' }
      ])
      await vi.advanceTimersByTimeAsync(1000)
      expect(mocks.saveHighlightsState).toHaveBeenCalledTimes(1)
      expect(lastSavedHighlights()).toEqual({
        'history:2': { response: [{ start: 10, end: 20, color: 'red', view: 'raw' }] }
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('restores persisted highlights with persist=true and merges with session marks without duplicates', async () => {
    mocks.getHighlightsState.mockResolvedValueOnce({
      'history:2': { response: [{ start: 10, end: 20, color: 'red', view: 'raw' }] }
    })
    await initAndLoad()
    expect(getHighlightMarks('history:2').response).toEqual([
      { start: 10, end: 20, color: 'red', view: 'raw', persist: true }
    ])
    setHighlightSideMarks('history:2', 'response', [
      { start: 10, end: 20, color: 'red', view: 'raw', persist: true },
      { start: 50, end: 60, color: 'blue', view: 'raw' }
    ])
    await loadAnnotationMarks()
    expect(getHighlightMarks('history:2').response).toHaveLength(2)
  })

  it('persists and restores permanent bookmarks (view + note kept, persist stripped in payload)', async () => {
    vi.useFakeTimers()
    try {
      mocks.getBookmarksState.mockResolvedValueOnce({
        'history:2': { response: [{ line: 8, note: '旧标记', view: 'pretty' }] }
      })
      await initAndLoad()
      // 恢复的永久书签
      expect(getBookmarkMarks('history:2').response).toEqual([
        { line: 8, note: '旧标记', view: 'pretty', persist: true }
      ])
      // 新增一条永久书签 + 一条一次性书签
      setBookmarkSideMarks('history:2', 'response', [
        { line: 8, note: '旧标记', view: 'pretty', persist: true },
        { line: 15, note: '新标记', view: 'pretty', persist: true },
        { line: 20, note: '临时', view: 'raw' }
      ])
      await vi.advanceTimersByTimeAsync(1000)
      expect(lastSavedBookmarks()).toEqual({
        'history:2': {
          response: [
            { line: 8, note: '旧标记', view: 'pretty' },
            { line: 15, note: '新标记', view: 'pretty' }
          ]
        }
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('flushes permanent marks through the project flush hook', async () => {
    await initAndLoad()
    setHighlightSideMarks('repeater:3', 'request', [
      { start: 0, end: 4, color: 'green', persist: true }
    ])
    expect(mocks.flushHandlers).toHaveLength(1)
    await mocks.flushHandlers[0]()
    expect(lastSavedHighlights()).toEqual({
      'repeater:3': { request: [{ start: 0, end: 4, color: 'green' }] }
    })
  })

  function lastSavedHighlights(): unknown {
    const calls = mocks.saveHighlightsState.mock.calls as unknown as unknown[][]
    return calls[calls.length - 1]?.[0]
  }

  function lastSavedBookmarks(): unknown {
    const calls = mocks.saveBookmarksState.mock.calls as unknown as unknown[][]
    return calls[calls.length - 1]?.[0]
  }

  async function initAndLoad(): Promise<void> {
    initMessageAnnotations()
    await loadAnnotationMarks()
    await Promise.resolve()
    await Promise.resolve()
  }
})
