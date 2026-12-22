import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import type { RequestItem } from '@/services/api'

const mocks = vi.hoisted(() => {
  const handlers: Record<string, (_payload: any) => void> = {}
  return {
    handlers,
    onRequestCaptured: vi.fn((cb: (payload: any) => void) => {
      handlers.requestCaptured = cb
    }),
    onTrafficEntryPromoted: vi.fn((cb: (payload: any) => void) => {
      handlers.promoted = cb
    }),
    onResponseCaptured: vi.fn((cb: (payload: any) => void) => {
      handlers.response = cb
    }),
    onRequestUpdated: vi.fn((cb: (payload: any) => void) => {
      handlers.updated = cb
    }),
    getTrafficConfig: vi.fn(),
    getTrafficRequests: vi.fn(),
    setTrafficRecording: vi.fn(),
    saveTrafficConfig: vi.fn(),
    removeTrafficEntries: vi.fn(),
    clearTraffic: vi.fn()
  }
})

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: mocks }))

import { defaultTrafficConfig } from '@/services/api/trafficTypes'
import { mergeTrafficEntries, TRAFFIC_FLUSH_DELAY_MS, TRAFFIC_MAX_ENTRIES, TRAFFIC_PAGE_SIZE, trafficStore } from './traffic'

function makeItem(id: number, overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: String(id),
    dataSequence: 0,
    method: 'GET',
    host: 'example.com',
    targetPort: 443,
    url: `https://example.com/${id}`,
    statusCode: 0,
    dateTime: new Date(0),
    responseLength: 0,
    contentType: '',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS: true,
    timestamp: new Date(0),
    duration: 0,
    headers: {},
    responseHeaders: {},
    requestBody: '',
    responseBody: '',
    ...overrides
  }
}

function page(items: RequestItem[], total = items.length, hasMore = false) {
  return { items, total, hasMore }
}

describe('mergeTrafficEntries', () => {
  it('dedupes by id keeping the incoming copy', () => {
    const merged = mergeTrafficEntries(
      [makeItem(1, { statusCode: 100 }), makeItem(2)],
      [makeItem(1, { statusCode: 200 })]
    )
    expect(merged.map((item) => item.id)).toEqual(['2', '1'])
    expect(merged.find((item) => item.id === '1')?.statusCode).toBe(200)
  })

  it('sorts by id desc and truncates to limit', () => {
    const merged = mergeTrafficEntries([], [makeItem(1), makeItem(3), makeItem(2)], 2)
    expect(merged.map((item) => item.id)).toEqual(['3', '2'])
  })

  it('returns existing list untouched for empty incoming', () => {
    const existing = [makeItem(5)]
    expect(mergeTrafficEntries(existing, [])).toBe(existing)
  })
})

describe('trafficStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    trafficStore.items.value = []
    trafficStore.total.value = 0
    trafficStore.hasMore.value = false
    trafficStore.loading.value = false
    trafficStore.loadingMore.value = false
    trafficStore.initialized.value = false
    trafficStore.error.value = ''
    trafficStore.config.value = defaultTrafficConfig()
    mocks.getTrafficConfig.mockReset().mockResolvedValue(defaultTrafficConfig())
    mocks.getTrafficRequests.mockReset().mockResolvedValue(page([]))
    mocks.setTrafficRecording.mockReset()
    mocks.saveTrafficConfig.mockReset()
    mocks.removeTrafficEntries.mockReset()
    mocks.clearTraffic.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const flushCaptureEvents = () => {
    vi.advanceTimersByTime(TRAFFIC_FLUSH_DELAY_MS)
  }

  it('init loads config and the first page', async () => {
    mocks.getTrafficConfig.mockResolvedValue({
      version: 1,
      recording: false,
      filter: defaultTrafficConfig().filter
    })
    mocks.getTrafficRequests.mockResolvedValue(page([makeItem(2), makeItem(1)], 7, true))

    await trafficStore.init()

    expect(mocks.getTrafficRequests).toHaveBeenCalledWith(null, TRAFFIC_PAGE_SIZE)
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['2', '1'])
    expect(trafficStore.total.value).toBe(7)
    expect(trafficStore.hasMore.value).toBe(true)
    expect(trafficStore.recording.value).toBe(false)
    expect(trafficStore.initialized.value).toBe(true)
    expect(trafficStore.error.value).toBe('')
  })

  it('init is idempotent once initialized', async () => {
    await trafficStore.init()
    await trafficStore.init()
    expect(mocks.getTrafficRequests).toHaveBeenCalledTimes(1)
  })

  it('refresh replaces loaded entries with the latest page', async () => {
    await trafficStore.init()
    trafficStore.items.value = [makeItem(30), makeItem(20), makeItem(10)]
    mocks.getTrafficRequests.mockResolvedValue(page([makeItem(40), makeItem(30)], 5, true))

    await trafficStore.refresh()

    expect(mocks.getTrafficRequests).toHaveBeenLastCalledWith(null, TRAFFIC_PAGE_SIZE)
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['40', '30'])
    expect(trafficStore.total.value).toBe(5)
    expect(trafficStore.hasMore.value).toBe(true)
  })

  it('init surfaces errors and allows a retry', async () => {
    mocks.getTrafficConfig.mockRejectedValueOnce(new Error('boom'))
    await expect(trafficStore.init()).rejects.toThrow('boom')
    expect(trafficStore.error.value).toBe('boom')
    expect(trafficStore.loading.value).toBe(false)
    expect(trafficStore.initialized.value).toBe(false)

    await trafficStore.init()
    expect(trafficStore.error.value).toBe('')
    expect(trafficStore.initialized.value).toBe(true)
  })

  it('loadEarlier appends older entries after the tail cursor', async () => {
    trafficStore.items.value = [makeItem(20), makeItem(10)]
    trafficStore.total.value = 6
    trafficStore.hasMore.value = true
    trafficStore.initialized.value = true
    mocks.getTrafficRequests.mockResolvedValue(page([makeItem(8), makeItem(6)], 6, false))

    await trafficStore.loadEarlier()

    expect(mocks.getTrafficRequests).toHaveBeenCalledWith(10, TRAFFIC_PAGE_SIZE)
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['20', '10', '8', '6'])
    expect(trafficStore.hasMore.value).toBe(false)
  })

  it('loadEarlier does nothing when there is no more history', async () => {
    trafficStore.hasMore.value = false
    await trafficStore.loadEarlier()
    expect(mocks.getTrafficRequests).not.toHaveBeenCalled()
  })

  it('upsert merges known ids and counts only new ones', () => {
    trafficStore.items.value = [makeItem(10)]
    trafficStore.total.value = 1

    trafficStore.upsert(makeItem(10, { statusCode: 404 }))
    expect(trafficStore.items.value[0].statusCode).toBe(404)
    expect(trafficStore.total.value).toBe(1)

    trafficStore.upsert(makeItem(20))
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['20', '10'])
    expect(trafficStore.total.value).toBe(2)
  })

  it('upsert fast path prepends newer ids and falls back for out-of-order ids', () => {
    trafficStore.items.value = [makeItem(20), makeItem(10)]
    trafficStore.total.value = 2

    trafficStore.upsert(makeItem(30))
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['30', '20', '10'])
    expect(trafficStore.total.value).toBe(3)

    trafficStore.upsert(makeItem(15))
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['30', '20', '15', '10'])
    expect(trafficStore.total.value).toBe(4)
  })

  it('upsert truncates to max entries when prepending newer ids', () => {
    trafficStore.items.value = Array.from({ length: TRAFFIC_MAX_ENTRIES }, (_, index) =>
      makeItem(TRAFFIC_MAX_ENTRIES - index)
    )
    trafficStore.total.value = TRAFFIC_MAX_ENTRIES

    trafficStore.upsert(makeItem(TRAFFIC_MAX_ENTRIES + 1))

    expect(trafficStore.items.value).toHaveLength(TRAFFIC_MAX_ENTRIES)
    expect(trafficStore.items.value[0].id).toBe(String(TRAFFIC_MAX_ENTRIES + 1))
    expect(trafficStore.total.value).toBe(TRAFFIC_MAX_ENTRIES + 1)
  })

  it('captured requests only enter when logger captured', async () => {
    await trafficStore.init()

    mocks.handlers.requestCaptured({ id: 15, logger_captured: false })
    flushCaptureEvents()
    expect(trafficStore.find('15')).toBeUndefined()

    mocks.handlers.requestCaptured({ id: 16, logger_captured: true })
    flushCaptureEvents()
    expect(trafficStore.find('16')?.loggerCaptured).toBe(true)
    expect(trafficStore.find('16')?.source).toBe('proxy')
    expect(trafficStore.total.value).toBe(1)
  })

  it('capture bursts coalesce and clear discards pending events', async () => {
    await trafficStore.init()

    mocks.handlers.requestCaptured({ id: 21, logger_captured: true })
    mocks.handlers.requestCaptured({ id: 22, logger_captured: true })
    expect(trafficStore.items.value).toHaveLength(0)
    flushCaptureEvents()
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['22', '21'])

    mocks.handlers.requestCaptured({ id: 23, logger_captured: true })
    mocks.clearTraffic.mockResolvedValue(0)
    await trafficStore.clear()
    flushCaptureEvents()
    expect(trafficStore.items.value).toHaveLength(0)
  })

  it('promotion events upsert the full dto', async () => {
    await trafficStore.init()

    mocks.handlers.promoted({ id: 12, logger_captured: true, status_code: 201, response_length: 99 })
    flushCaptureEvents()
    const item = trafficStore.find('12')
    expect(item?.statusCode).toBe(201)
    expect(item?.responseLength).toBe(99)
    expect(item?.loggerCaptured).toBe(true)

    mocks.handlers.promoted({})
    flushCaptureEvents()
    expect(trafficStore.items.value).toHaveLength(1)
  })

  it('response and metadata events update known rows only', () => {
    trafficStore.upsert(makeItem(10))

    mocks.handlers.response({ request_id: '10', status_code: 200, size: 321 })
    flushCaptureEvents()
    expect(trafficStore.find('10')?.statusCode).toBe(200)
    expect(trafficStore.find('10')?.responseLength).toBe(321)
    expect(trafficStore.find('10')?.hasResponse).toBe(true)

    mocks.handlers.response({ request_id: '999', status_code: 500 })
    mocks.handlers.updated({ id: '10', note: '重点', color: 'red' })
    flushCaptureEvents()
    expect(trafficStore.find('10')?.note).toBe('重点')
    expect(trafficStore.find('10')?.color).toBe('red')
  })

  it('removeEntries drops rows and decreases total by backend count', async () => {
    trafficStore.items.value = [makeItem(30), makeItem(20), makeItem(10)]
    trafficStore.total.value = 3
    mocks.removeTrafficEntries.mockResolvedValue(2)

    await trafficStore.removeEntries(['30', '20'])

    expect(mocks.removeTrafficEntries).toHaveBeenCalledWith(['30', '20'])
    expect(trafficStore.items.value.map((item) => item.id)).toEqual(['10'])
    expect(trafficStore.total.value).toBe(1)
  })

  it('removeEntries ignores empty selections', async () => {
    await trafficStore.removeEntries([])
    expect(mocks.removeTrafficEntries).not.toHaveBeenCalled()
  })

  it('clear empties the list and resets paging', async () => {
    trafficStore.items.value = [makeItem(1)]
    trafficStore.total.value = 1
    trafficStore.hasMore.value = true
    mocks.clearTraffic.mockResolvedValue(1)

    await trafficStore.clear()

    expect(trafficStore.items.value).toEqual([])
    expect(trafficStore.total.value).toBe(0)
    expect(trafficStore.hasMore.value).toBe(false)
  })

  it('recording and config updates adopt backend responses', async () => {
    const paused = { ...defaultTrafficConfig(), recording: false }
    mocks.setTrafficRecording.mockResolvedValue(paused)
    await trafficStore.setRecording(false)
    expect(trafficStore.recording.value).toBe(false)

    const custom = {
      ...defaultTrafficConfig(),
      filter: { ...defaultTrafficConfig().filter, hostInclude: 'api.' }
    }
    mocks.saveTrafficConfig.mockResolvedValue(custom)
    await trafficStore.saveConfig(custom)
    expect(mocks.saveTrafficConfig).toHaveBeenCalledWith(custom)
    expect(trafficStore.config.value.filter.hostInclude).toBe('api.')
  })
})
