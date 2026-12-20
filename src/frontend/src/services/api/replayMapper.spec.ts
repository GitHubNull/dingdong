import { describe, expect, it } from 'vitest'
import { MANUAL_PIPELINE_BLOCKED_PREFIX } from './manualPipeline'
import { createReplayRequestData } from './replayMapper'

describe('createReplayRequestData', () => {
  it('sends text bodies unchanged', () => {
    const data = createReplayRequestData({
      id: '4',
      method: 'POST',
      url: 'http://example.com/upload',
      headers: { 'Content-Type': 'text/plain' },
      requestBody: 'hello'
    }, { timeout: 30000 })

    expect(data.body).toBe('hello')
    expect(data.body_base64).toBeUndefined()
    expect(data.original_request_id).toBe(4)
    expect(data.timeout).toBe(30000)
  })

  it('sends binary bodies as base64 for raw replay', () => {
    const data = createReplayRequestData({
      id: '5',
      method: 'POST',
      url: 'http://example.com/upload',
      headers: { 'Content-Type': 'application/octet-stream' },
      requestBody: 'AAH/AQ=='
    }, {})

    expect(data.body).toBe('')
    expect(data.body_base64).toBe('AAH/AQ==')
  })

  it('prefers the exact edited body bytes', () => {
    const data = createReplayRequestData({
      id: '7',
      method: 'POST',
      url: 'http://example.com/upload',
      headers: { 'Content-Type': 'text/plain' },
      requestBody: 'replacement text',
      requestBodyBase64: 'AAH/'
    }, {})

    expect(data.body).toBe('')
    expect(data.body_base64).toBe('AAH/')
  })

  it('keeps non-base64 binary bodies as literal text', () => {
    const data = createReplayRequestData({
      id: '6',
      method: 'POST',
      url: 'http://example.com/upload',
      headers: { 'Content-Type': 'application/octet-stream' },
      requestBody: 'not base64?'
    }, {})

    expect(data.body).toBe('not base64?')
    expect(data.body_base64).toBeUndefined()
  })

  it('prefers sourceRequestId over the frontend entry id', () => {
    const data = createReplayRequestData({
      id: 'repeater-1700000000000-abc123',
      sourceRequestId: 9,
      method: 'GET',
      url: 'http://example.com/',
      headers: {}
    }, {})

    expect(data.original_request_id).toBe(9)
  })

  it('falls back to 1 when only a frontend entry id exists', () => {
    const data = createReplayRequestData({
      id: 'repeater-1700000000000-abc123',
      method: 'GET',
      url: 'http://example.com/',
      headers: {}
    }, {})

    expect(data.original_request_id).toBe(1)
  })

  it('whitelists manualPipeline and keeps it after ...config', () => {
    const data = createReplayRequestData({
      id: 'repeater-1',
      sourceRequestId: 12,
      method: 'POST',
      url: 'http://example.com/api',
      headers: { 'Content-Type': 'text/plain' },
      requestBody: '明文',
      requestBodyBase64: '5piO5paH',
      manualPipeline: {
        encryptGraphId: ' g-enc ',
        encryptGraphName: '加密图',
        decryptGraphId: 'g-dec',
        decryptGraphName: '解密图',
        sourceRequestId: 12,
        evil: 'ignored'
      }
    }, { timeout: 1000, manualPipeline: { encryptGraphId: 'overridden' } })

    expect(data.timeout).toBe(1000)
    expect(data.manualPipeline).toEqual({
      encryptGraphId: 'g-enc',
      encryptGraphName: '加密图',
      decryptGraphId: 'g-dec',
      decryptGraphName: '解密图',
      sourceRequestId: 12
    })
    expect(data.body).toBe('')
    expect(data.body_base64).toBe('5piO5paH')
  })

  it('rejects invalid manualPipeline before sending', () => {
    for (const manualPipeline of [{}, { encryptGraphId: '   ' }, { encryptGraphId: 1 }, 'bad']) {
      expect(() =>
        createReplayRequestData({
          id: 1,
          method: 'POST',
          url: 'http://example.com',
          headers: {},
          requestBody: 'x',
          manualPipeline
        }, {})
      ).toThrowError(new RegExp(`^${MANUAL_PIPELINE_BLOCKED_PREFIX}`))
    }
  })
})
