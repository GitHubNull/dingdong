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

  it('calls pipeline_manual_run through wsTransport for manual pipeline runs', async () => {
    const result = {
      requestId: 12,
      side: 'request',
      graphId: 'g-manual',
      graphName: '手动解密',
      ok: true,
      applied: true,
      error: null,
      direction: 'request',
      method: 'POST',
      url: 'http://example.com/api',
      statusCode: 0,
      headers: {},
      bodyBase64: '',
      durationMs: 1,
      outcomes: []
    }
    const { adapter, invoke } = mockInvoke(result)
    const input = { requestId: 12, side: 'request' as const, graphId: 'g-manual' }
    const out = await adapter.pipelineManualRun(input)
    expect(invoke).toHaveBeenCalledWith('pipeline_manual_run', { input })
    expect(out).toEqual(result)
  })

  it('starts from saved config without injecting a default port', async () => {
    const { adapter, invoke } = mockInvoke({ success: true })
    await adapter.startProxy()
    expect(invoke).toHaveBeenCalledWith('start_proxy', {})
    await adapter.restartProxy()
    expect(invoke).toHaveBeenCalledWith('restart_proxy', {})
    await adapter.startProxy(8899)
    expect(invoke).toHaveBeenCalledWith('start_proxy', { port: 8899 })
  })

  it('forwards listener config commands unchanged', async () => {
    const { adapter, invoke } = mockInvoke({ listeners: [] })
    await adapter.getProxyConfig()
    expect(invoke).toHaveBeenCalledWith('get_proxy_config')
    await adapter.saveProxyListeners([{ host: '0.0.0.0', port: 8888 }])
    expect(invoke).toHaveBeenCalledWith('save_proxy_listeners', {
      listeners: [{ host: '0.0.0.0', port: 8888 }]
    })
    await adapter.call('proxy.saveListeners', { listeners: [{ host: '127.0.0.1', port: 8899 }] })
    expect(invoke).toHaveBeenLastCalledWith('save_proxy_listeners', {
      listeners: [{ host: '127.0.0.1', port: 8899 }]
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

  it('uses the script enable command contract', async () => {
    const { adapter, invoke } = mockInvoke([])
    await adapter.setFilterScriptEnabled('script-1', true)
    expect(invoke).toHaveBeenCalledWith('set_filter_script_enabled', { id: 'script-1', enabled: true })
  })

  it('rejects unknown generic methods instead of returning fake success', async () => {
    const adapter = new WebDebugAdapter()
    await expect(adapter.call('not.supported')).rejects.toThrow('Unknown method')
  })
})
