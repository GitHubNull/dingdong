import { describe, expect, it, vi } from 'vitest'
import { WebDebugAdapter } from './webDebugAdapter'

function mockInvoke(result: unknown) {
  const adapter = new WebDebugAdapter()
  const invoke = vi.fn().mockResolvedValue(result)
  ;(adapter as any).transport.invoke = invoke
  return { adapter, invoke }
}

describe('WebDebugAdapter', () => {
  it('maps request rows through the shared request mapper', async () => {
    const { adapter, invoke } = mockInvoke([{
      id: 7,
      method: 'GET',
      url: 'https://example.com/path?q=1',
      host: 'example.com',
      port: 443,
      timestamp: '2026-01-01T00:00:00Z',
      headers: {},
      data_sequence: 3
    }])
    const requests = await adapter.getRequests({ limit: 50, offset: 10 })
    expect(invoke).toHaveBeenCalledWith('get_requests', { limit: 50, offset: 10 })
    expect(requests[0]).toMatchObject({
      id: '7',
      dataSequence: 3,
      hasParams: true,
      isTLS: true,
      statusCode: 0
    })
  })

  it('uses the existing replay request and history contract', async () => {
    const { adapter, invoke } = mockInvoke([])
    await adapter.replayRequestWithConfig({
      id: '9',
      method: 'POST',
      url: 'https://example.com',
      headers: { x: 'y' },
      requestBody: 'body'
    }, { timeout: 10 })
    expect(invoke).toHaveBeenCalledWith('replay_request', {
      request_data: {
        method: 'POST',
        url: 'https://example.com',
        headers: { x: 'y' },
        body: 'body',
        original_request_id: 9,
        timeout: 10
      }
    })
  })

  it('fans raw backend events out to adapter listeners', () => {
    const adapter = new WebDebugAdapter()
    const captured = vi.fn()
    const proxyStatus = vi.fn()
    adapter.on('requestCaptured', captured)
    adapter.on('proxyStatus', proxyStatus)
    ;(adapter as any).handleTransportEvent('request:captured', { id: 1 })
    ;(adapter as any).handleTransportEvent('proxy:statusChanged', { running: true })
    expect(captured).toHaveBeenCalledWith({ id: 1 })
    expect(proxyStatus).toHaveBeenCalledWith({ running: true })
  })

  it('rejects unknown generic methods instead of returning fake success', async () => {
    const adapter = new WebDebugAdapter()
    await expect(adapter.call('not.supported')).rejects.toThrow('Unknown method')
  })
})
