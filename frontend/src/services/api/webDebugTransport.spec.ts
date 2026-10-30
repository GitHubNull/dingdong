import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebDebugTransport } from './webDebugTransport'

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  readonly sent: string[] = []

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this)
    queueMicrotask(() => this.onopen?.())
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.onclose?.()
  }

  emit(event: string, payload: unknown = {}): void {
    this.onmessage?.({ data: JSON.stringify({ event, payload }) })
  }
}

async function connect(transport: WebDebugTransport): Promise<FakeWebSocket> {
  const connecting = transport.connect()
  await vi.waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0))
  const socket = FakeWebSocket.instances[FakeWebSocket.instances.length - 1]
  await vi.waitFor(() => expect(socket.sent.length).toBe(1))
  socket.emit('debug:ready')
  await connecting
  return socket
}

beforeEach(() => {
  FakeWebSocket.instances = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response(
    JSON.stringify({ token: 'test-token', port: 1421 }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  ))))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('WebDebugTransport', () => {
  it('authenticates in the first frame and keeps the token out of the URL', async () => {
    const onEvent = vi.fn()
    const transport = new WebDebugTransport(onEvent, vi.fn())
    const socket = await connect(transport)
    expect(socket.url).toBe('ws://127.0.0.1:1421/events')
    expect(socket.url).not.toContain('test-token')
    expect(JSON.parse(socket.sent[0])).toEqual({ type: 'auth', token: 'test-token' })
    socket.emit('request:captured', { id: 1 })
    expect(onEvent).toHaveBeenCalledWith('request:captured', { id: 1 })
    expect(transport.isConnected()).toBe(true)
    transport.disconnect()
  })

  it('reconnects once and requests application resynchronization', async () => {
    const reconnected = vi.fn()
    const transport = new WebDebugTransport(vi.fn(), reconnected)
    const first = await connect(transport)
    vi.useFakeTimers()
    first.close()
    expect(transport.isConnected()).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(FakeWebSocket.instances).toHaveLength(2)
    const second = FakeWebSocket.instances[1]
    await vi.advanceTimersByTimeAsync(0)
    second.emit('debug:ready')
    await vi.advanceTimersByTimeAsync(0)
    expect(reconnected).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(20000)
    expect(FakeWebSocket.instances).toHaveLength(2)
    transport.disconnect()
  })
})
