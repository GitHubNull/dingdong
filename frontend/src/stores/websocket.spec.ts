import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mapWsFrameFeedRow } from '@/services/api'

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

function feedDto(id: number, sessionId = 1, direction: 'c2s' | 's2c' = 'c2s', frameType = 'text') {
  return {
    id,
    sessionId,
    direction,
    frameType,
    size: 4,
    timestamp: '2026-11-02T08:00:00Z',
    isIntercepted: false,
    isModified: false,
    isDropped: false,
    truncated: false,
    url: 'ws://a.test/ws',
    host: 'a.test',
    isTls: false,
    listenPort: 8888
  }
}

function sessionDto(id = 1) {
  return {
    id,
    url: 'ws://a.test/ws',
    host: 'a.test',
    path: '/ws',
    isTls: false,
    listenPort: 8888,
    status: 'open',
    frameCountC2s: 0,
    frameCountS2c: 0,
    startedAt: '2026-11-02T08:00:00Z'
  }
}

describe('wsStore', () => {
  let handlers: {
    captured: (payload: unknown) => void
    frame: (payload: unknown) => void
    closed: (payload: unknown) => void
  } | null = null

  beforeEach(() => {
    vi.useFakeTimers()
    wsStore.sessions.value = []
    wsStore.feedRows.value = []
    wsStore.feedTotal.value = 0
    wsStore.feedPage.value = 0
    wsStore.feedPageSize.value = 100
    wsStore.feedDirection.value = ''
    wsStore.feedFrameType.value = ''
    wsStore.feedSessionId.value = null
    wsStore.feedSearch.value = ''
    wsStore.selectedMessage.value = null
    wsStore.stats.value = {
      totalFrames: 0,
      c2sFrames: 0,
      s2cFrames: 0,
      openSessions: 0,
      totalSessions: 0
    }
    Object.values(mocks).forEach((mock) => mock.mockReset())
    mocks.getWebsocketSessions.mockResolvedValue([])
    mocks.getWebsocketFrameFeed.mockResolvedValue({ rows: [], total: 0 })
    mocks.getWebsocketStats.mockResolvedValue({
      totalFrames: 0,
      c2sFrames: 0,
      s2cFrames: 0,
      openSessions: 0,
      totalSessions: 0
    })
    if (!handlers) {
      wsStore.init()
      handlers = {
        captured: mocks.onWebsocketSessionCaptured.mock.calls[0][0],
        frame: mocks.onWebsocketFrameCaptured.mock.calls[0][0],
        closed: mocks.onWebsocketSessionClosed.mock.calls[0][0]
      }
    }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('loads a flat feed with filters and pagination', async () => {
    mocks.getWebsocketFrameFeed.mockResolvedValueOnce({
      rows: [mapWsFrameFeedRow(feedDto(2)), mapWsFrameFeedRow(feedDto(1))],
      total: 120
    })
    wsStore.feedSessionId.value = 1
    wsStore.feedDirection.value = 'c2s'
    await wsStore.setFeedFilters({ frameType: 'text' })
    expect(mocks.getWebsocketFrameFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'c2s',
        frameType: 'text',
        sessionId: 1,
        limit: 100,
        offset: 0
      })
    )
    expect(wsStore.feedRows.value.map((row) => row.id)).toEqual([2, 1])
    expect(wsStore.feedTotal.value).toBe(120)

    await wsStore.setFeedPage(1)
    expect(mocks.getWebsocketFrameFeed).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 100 })
    )
  })

  it('prepends live frames on page one when filters match', () => {
    handlers!.captured(sessionDto(1))
    handlers!.frame(feedDto(10))
    expect(wsStore.feedRows.value.length).toBe(0)
    vi.advanceTimersByTime(50)
    expect(wsStore.feedRows.value.map((row) => row.id)).toEqual([10])
    expect(wsStore.feedRows.value[0].url).toBe('ws://a.test/ws')
    expect(wsStore.feedRows.value[0].listenPort).toBe(8888)
    expect(wsStore.feedTotal.value).toBe(1)
    expect(wsStore.stats.value.totalFrames).toBe(1)
  })

  it('ignores live frames that do not match active filters', () => {
    wsStore.feedDirection.value = 's2c'
    handlers!.frame(feedDto(11, 1, 'c2s'))
    vi.advanceTimersByTime(50)
    expect(wsStore.feedRows.value.length).toBe(0)
    expect(wsStore.feedTotal.value).toBe(0)
    expect(wsStore.stats.value.totalFrames).toBe(1)
  })

  it('tracks session totals and open sessions from session events', () => {
    handlers!.captured(sessionDto(7))
    handlers!.captured(sessionDto(7))
    expect(wsStore.sessions.value.length).toBe(1)
    expect(wsStore.stats.value.totalSessions).toBe(1)
    expect(wsStore.stats.value.openSessions).toBe(1)

    handlers!.closed({ id: 7, status: 'closed', closeCode: 1000, endedAt: '2026-11-02T08:00:01Z' })
    expect(wsStore.stats.value.openSessions).toBe(0)
    expect(wsStore.sessions.value[0].status).toBe('closed')
    expect(wsStore.sessions.value[0].closeCode).toBe(1000)
  })

  it('clears rows and totals from the store', async () => {
    wsStore.feedRows.value = [mapWsFrameFeedRow(feedDto(3))]
    wsStore.feedTotal.value = 1
    mocks.clearWebsocketHistory.mockResolvedValue(undefined)
    await wsStore.clearHistory()
    expect(mocks.clearWebsocketHistory).toHaveBeenCalled()
    expect(wsStore.feedRows.value.length).toBe(0)
    expect(wsStore.feedTotal.value).toBe(0)
  })
})
