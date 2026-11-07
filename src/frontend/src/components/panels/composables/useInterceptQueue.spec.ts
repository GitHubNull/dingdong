import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  onInterceptQueueUpdated: vi.fn(),
  onInterceptStatusChanged: vi.fn(),
  getInterceptStatus: vi.fn(),
  getInterceptQueue: vi.fn(),
  offEvent: vi.fn()
}))

vi.mock('@/services/api', () => ({ apiService: mocks }))
vi.mock('@/utils/logger', () => ({
  useLogger: () => ({ info: vi.fn(), error: vi.fn(), warn: vi.fn() })
}))

import { useInterceptQueue } from './useInterceptQueue'

describe('useInterceptQueue WS entries', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset())
    mocks.getInterceptStatus.mockResolvedValue({ enabled: false })
    mocks.getInterceptQueue.mockResolvedValue([])
  })

  const setup = async () => {
    const queue = useInterceptQueue()
    await queue.loadInterceptState()
    const onQueueUpdated = mocks.onInterceptQueueUpdated.mock.calls[0][0] as (q: unknown[]) => void
    return { queue, onQueueUpdated }
  }

  it('maps websocket queue items with kind/direction/frameType', async () => {
    const { queue, onQueueUpdated } = await setup()
    onQueueUpdated([
      {
        id: 'intercept-1',
        method: 'WS',
        url: 'wss://example.com/ws',
        timestamp: '2026-11-02T08:00:00Z',
        headers: {},
        body: '{"hello":1}',
        requestBody: '{"hello":1}',
        kind: 'websocket',
        direction: 'c2s',
        frame_type: 'text',
        session_id: 7,
        frame_id: 11
      },
      {
        id: 'intercept-2',
        method: 'GET',
        url: 'https://example.com/',
        timestamp: '2026-11-02T08:00:01Z',
        headers: {},
        body: '',
        requestBody: '',
        kind: 'http'
      }
    ])

    const ws = queue.interceptQueue.value[0]
    expect(ws.kind).toBe('websocket')
    expect(ws.direction).toBe('c2s')
    expect(ws.frameType).toBe('text')
    expect(ws.sessionId).toBe(7)
    expect(ws.frameId).toBe(11)
    expect(queue.isWsEntry(ws)).toBe(true)
    expect(queue.isWsEntry(queue.interceptQueue.value[1])).toBe(false)
  })

  it('maps camelCase frame fields as fallback', async () => {
    const { queue, onQueueUpdated } = await setup()
    onQueueUpdated([
      {
        id: 'intercept-3',
        method: 'WS',
        url: 'wss://example.com/ws',
        timestamp: '2026-11-02T08:00:00Z',
        headers: {},
        body: 'AAAA',
        requestBody: 'AAAA',
        kind: 'websocket',
        direction: 's2c',
        frameType: 'binary'
      }
    ])
    expect(queue.interceptQueue.value[0].frameType).toBe('binary')
  })

  it('resolves the WS method badge class', () => {
    const { getMethodClass } = useInterceptQueue()
    expect(getMethodClass('WS')).toBe('method-ws')
    expect(getMethodClass('GET')).toBe('method-get')
  })

  it('selects the modification kind based on the queued item', async () => {
    const { queue, onQueueUpdated } = await setup()
    onQueueUpdated([
      {
        id: 'intercept-9',
        method: 'WS',
        url: 'wss://example.com/ws',
        timestamp: '2026-11-02T08:00:00Z',
        headers: {},
        kind: 'websocket',
        direction: 'c2s',
        frame_type: 'text'
      }
    ])

    queue.modifyRequest('intercept-9')
    expect(queue.selectedModificationKind.value).toBe('websocket')
    expect(queue.showModificationModal.value).toBe(true)

    queue.modifyRequest('missing-id')
    expect(queue.selectedModificationKind.value).toBe('http')
  })
})
