import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mapWsFrameFeedRow, mapWsSession } from '@/services/api'

const mocks = vi.hoisted(() => ({
  getWebsocketSessions: vi.fn(),
  getWebsocketFrameFeed: vi.fn(),
  getWebsocketFrame: vi.fn(),
  getWebsocketStats: vi.fn(),
  clearWebsocketHistory: vi.fn(),
  onWebsocketSessionCaptured: vi.fn(),
  onWebsocketFrameCaptured: vi.fn(),
  onWebsocketSessionClosed: vi.fn()
}))

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: mocks }))

import { wsStore } from './websocket'
import { emptyStats, feedDto, flushPromises, sessionDto } from './websocketTestUtils'

describe('wsStore', () => {
  let handlers: {
    captured: (payload: unknown) => void
    frame: (payload: unknown) => void
    closed: (payload: unknown) => void
  }

  beforeAll(async () => {
    vi.useRealTimers()
    Object.values(mocks).forEach((mock) => mock.mockReset())
    mocks.getWebsocketSessions.mockResolvedValue([])
    mocks.getWebsocketFrameFeed.mockResolvedValue({ rows: [], total: 0 })
    mocks.getWebsocketFrame.mockResolvedValue(null)
    mocks.getWebsocketStats.mockResolvedValue(emptyStats())
    mocks.clearWebsocketHistory.mockResolvedValue(undefined)
    wsStore.init()
    handlers = {
      captured: mocks.onWebsocketSessionCaptured.mock.calls[0][0],
      frame: mocks.onWebsocketFrameCaptured.mock.calls[0][0],
      closed: mocks.onWebsocketSessionClosed.mock.calls[0][0]
    }
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  beforeEach(async () => {
    vi.useFakeTimers()
    Object.values(mocks).forEach((mock) => mock.mockReset())
    mocks.getWebsocketSessions.mockResolvedValue([])
    mocks.getWebsocketFrameFeed.mockResolvedValue({ rows: [], total: 0 })
    mocks.getWebsocketFrame.mockResolvedValue(null)
    mocks.getWebsocketStats.mockResolvedValue(emptyStats())
    mocks.clearWebsocketHistory.mockResolvedValue(undefined)

    wsStore.selectedSessionId.value = -1
    await wsStore.selectSession(null)
    wsStore.sessions.value = []
    wsStore.selectedSessionId.value = null
    wsStore.frames.value = []
    wsStore.frameTotal.value = 0
    wsStore.framePage.value = 0
    wsStore.framePageSize.value = 100
    wsStore.frameDirection.value = ''
    wsStore.frameFrameType.value = ''
    wsStore.frameSort.value = ''
    wsStore.frameSortOrder.value = null
    wsStore.frameLoading.value = false
    wsStore.selectedMessage.value = null
    wsStore.sessionsLoading.value = false
    wsStore.stats.value = emptyStats()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('auto-selects the newest session and loads only that session frames', async () => {
    mocks.getWebsocketSessions.mockResolvedValue([
      mapWsSession(sessionDto(2)),
      mapWsSession(sessionDto(1))
    ])
    mocks.getWebsocketStats.mockResolvedValue({ ...emptyStats(), totalSessions: 2, openSessions: 2 })
    mocks.getWebsocketFrameFeed.mockResolvedValue({
      rows: [mapWsFrameFeedRow(feedDto(20, 2)), mapWsFrameFeedRow(feedDto(19, 2))],
      total: 2
    })

    await wsStore.refresh()

    expect(mocks.getWebsocketSessions).toHaveBeenCalledWith(500, 0)
    expect(mocks.getWebsocketFrameFeed).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 2,
      limit: 100,
      offset: 0
    }))
    expect(wsStore.selectedSessionId.value).toBe(2)
    expect(wsStore.frames.value.map((row) => row.id)).toEqual([20, 19])
    expect(wsStore.frameTotal.value).toBe(2)
  })

  it('never queries frames when no session is selected', async () => {
    await wsStore.refresh()
    expect(wsStore.selectedSessionId.value).toBeNull()
    expect(mocks.getWebsocketFrameFeed).not.toHaveBeenCalled()

    await wsStore.setFrameFilters({ direction: 'c2s' })
    expect(mocks.getWebsocketFrameFeed).not.toHaveBeenCalled()
  })

  it('applies direction/type filters and pagination for the selected session', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    await wsStore.selectSession(1)
    mocks.getWebsocketFrameFeed.mockClear()

    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(5, 1))],
      total: 120
    })
    await wsStore.setFrameFilters({ direction: 'c2s', frameType: 'text' })
    expect(mocks.getWebsocketFrameFeed).toHaveBeenLastCalledWith(expect.objectContaining({
      sessionId: 1,
      direction: 'c2s',
      frameType: 'text',
      limit: 100,
      offset: 0
    }))
    expect(wsStore.frameTotal.value).toBe(120)

    await wsStore.setFramePage(1)
    expect(mocks.getWebsocketFrameFeed).toHaveBeenLastCalledWith(expect.objectContaining({
      sessionId: 1,
      offset: 100
    }))
  })

  it('drops stale frame responses after switching sessions', async () => {
    let resolveFirst!: (value: unknown) => void
    mocks.getWebsocketFrameFeed.mockImplementationOnce(
      () => new Promise((resolve) => { resolveFirst = resolve })
    )
    wsStore.sessions.value = [mapWsSession(sessionDto(1)), mapWsSession(sessionDto(2))]

    const first = wsStore.selectSession(1)
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(9, 2))],
      total: 1
    })
    await wsStore.selectSession(2)
    resolveFirst({ rows: [mapWsFrameFeedRow(feedDto(1, 1))], total: 5 })
    await first

    expect(wsStore.selectedSessionId.value).toBe(2)
    expect(wsStore.frames.value.map((row) => row.id)).toEqual([9])
    expect(wsStore.frameTotal.value).toBe(1)
  })

  it('pushes frame sorting to the backend query and resets to default order', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    await wsStore.selectSession(1)
    mocks.getWebsocketFrameFeed.mockClear()

    await wsStore.setFrameSort('size', 'asc')
    expect(mocks.getWebsocketFrameFeed).toHaveBeenLastCalledWith(expect.objectContaining({
      sessionId: 1,
      sort: 'size',
      order: 'asc',
      offset: 0
    }))
    expect(wsStore.frameSort.value).toBe('size')
    expect(wsStore.frameSortOrder.value).toBe('asc')

    await wsStore.setFrameSort('', null)
    expect(mocks.getWebsocketFrameFeed).toHaveBeenLastCalledWith(expect.objectContaining({
      sessionId: 1,
      sort: undefined,
      order: undefined
    }))
    expect(wsStore.frameSort.value).toBe('')

    const calls = mocks.getWebsocketFrameFeed.mock.calls.length
    await wsStore.setFrameSort('evil', 'asc')
    expect(mocks.getWebsocketFrameFeed.mock.calls.length).toBe(calls)
  })

  it('skips live prepend while a custom frame sort is active', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(10, 1))],
      total: 1
    })
    await wsStore.selectSession(1)
    wsStore.frameSort.value = 'size'
    wsStore.frameSortOrder.value = 'asc'

    handlers.frame(feedDto(15, 1))
    vi.advanceTimersByTime(50)
    expect(wsStore.frames.value.map((row) => row.id)).toEqual([10])
    expect(wsStore.frameTotal.value).toBe(1)
    expect(wsStore.stats.value.totalFrames).toBe(1)
  })

  it('prepends live frames only for the selected session, dedupes and batches', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1)), mapWsSession(sessionDto(2))]
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(10, 1))],
      total: 1
    })
    await wsStore.selectSession(1)

    handlers.frame(feedDto(11, 2))
    handlers.frame(feedDto(12, 1))
    handlers.frame(feedDto(12, 1))
    expect(wsStore.frameTotal.value).toBe(2)
    expect(wsStore.frames.value.map((row) => row.id)).toEqual([10])

    vi.advanceTimersByTime(50)
    expect(wsStore.frames.value.map((row) => row.id)).toEqual([12, 10])
    expect(wsStore.stats.value.totalFrames).toBe(3)
    expect(wsStore.sessions.value.find((s) => s.id === 1)?.frameCountC2s).toBe(2)

    handlers.frame(feedDto(12, 1))
    expect(wsStore.frameTotal.value).toBe(2)
  })

  it('ignores live frames that do not match active filters but still counts stats', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    await wsStore.selectSession(1)
    wsStore.frameDirection.value = 's2c'
    handlers.frame(feedDto(11, 1, 'c2s'))
    vi.advanceTimersByTime(50)
    expect(wsStore.frames.value).toHaveLength(0)
    expect(wsStore.frameTotal.value).toBe(0)
    expect(wsStore.stats.value.totalFrames).toBe(1)
  })

  it('merges frames arriving during an in-flight load without loss or double counting', async () => {
    let resolveLoad!: (value: unknown) => void
    mocks.getWebsocketFrameFeed.mockImplementationOnce(
      () => new Promise((resolve) => { resolveLoad = resolve })
    )
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    const pending = wsStore.selectSession(1)

    handlers.frame(feedDto(21, 1))
    resolveLoad({ rows: [mapWsFrameFeedRow(feedDto(20, 1))], total: 1 })
    await pending

    expect(wsStore.frames.value.map((row) => row.id)).toEqual([21, 20])
    expect(wsStore.frameTotal.value).toBe(2)
  })

  it('auto-selects the first live session only when nothing is selected', async () => {
    handlers.captured(sessionDto(7))
    handlers.captured(sessionDto(7))
    expect(wsStore.sessions.value).toHaveLength(1)
    expect(wsStore.stats.value.totalSessions).toBe(1)
    expect(wsStore.stats.value.openSessions).toBe(1)
    expect(wsStore.selectedSessionId.value).toBe(7)

    handlers.captured(sessionDto(8))
    expect(wsStore.selectedSessionId.value).toBe(7)

    handlers.closed({ id: 7, status: 'closed', closeCode: 1000, endedAt: '2026-11-02T08:00:01Z' })
    expect(wsStore.stats.value.openSessions).toBe(1)
    expect(wsStore.sessions.value.find((s) => s.id === 7)?.status).toBe('closed')
    expect(wsStore.sessions.value.find((s) => s.id === 7)?.closeCode).toBe(1000)
  })

  it('loads frame detail only for selected-session messages', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(10, 1))],
      total: 1
    })
    await wsStore.selectSession(1)
    const row = wsStore.frames.value[0]
    mocks.getWebsocketFrame.mockResolvedValueOnce({
      id: 10,
      sessionId: 1,
      direction: 'c2s',
      frameType: 'text',
      text: 'hello',
      size: 5,
      timestamp: '2026-11-02T08:00:00Z',
      isModified: false,
      isDropped: false,
      truncated: false
    })

    await wsStore.selectMessage({ ...row, sessionId: 2 })
    expect(wsStore.selectedMessage.value).toBeNull()
    expect(mocks.getWebsocketFrame).not.toHaveBeenCalled()

    await wsStore.selectMessage(row)
    expect(mocks.getWebsocketFrame).toHaveBeenCalledWith(10)
    expect(wsStore.selectedMessage.value?.text).toBe('hello')
    expect(wsStore.frames.value[0].text).toBe('hello')
  })

  it('reloads current selection on refresh and falls back when the session disappears', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1)), mapWsSession(sessionDto(2))]
    await wsStore.selectSession(1)
    mocks.getWebsocketFrameFeed.mockClear()

    mocks.getWebsocketSessions.mockResolvedValueOnce([
      mapWsSession(sessionDto(1)),
      mapWsSession(sessionDto(2))
    ])
    await wsStore.refresh()
    expect(wsStore.selectedSessionId.value).toBe(1)
    expect(mocks.getWebsocketFrameFeed).toHaveBeenCalledTimes(1)

    mocks.getWebsocketSessions.mockResolvedValueOnce([mapWsSession(sessionDto(3))])
    await wsStore.selectSession(1)
    await wsStore.refresh()
    expect(wsStore.selectedSessionId.value).toBe(3)
  })

  it('clears sessions, frames, selection and messages', async () => {
    wsStore.sessions.value = [mapWsSession(sessionDto(1))]
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(3, 1))],
      total: 1
    })
    await wsStore.selectSession(1)
    wsStore.selectedMessage.value = wsStore.frames.value[0]
    mocks.getWebsocketStats.mockResolvedValue(emptyStats())

    await wsStore.clearHistory()

    expect(mocks.clearWebsocketHistory).toHaveBeenCalled()
    expect(wsStore.sessions.value).toHaveLength(0)
    expect(wsStore.selectedSessionId.value).toBeNull()
    expect(wsStore.frames.value).toHaveLength(0)
    expect(wsStore.frameTotal.value).toBe(0)
    expect(wsStore.selectedMessage.value).toBeNull()
  })
})
