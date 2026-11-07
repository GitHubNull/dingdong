import { describe, expect, it } from 'vitest'

import type { IntruderResultRow } from '@/services/api'
import type { IntruderRun } from '@/stores/intruderRunModel'
import { bytesToBase64 } from '@/utils/encoding'
import { buildResultMessage } from './resultMessage'

function base64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text))
}

function run(overrides: Partial<IntruderRun> = {}): IntruderRun {
  return {
    attackId: 'a1',
    runNo: 1,
    targetId: 't1',
    targetTitle: 'POST https://api.test/login',
    templateText: 'POST https://api.test/login?x=1\nHost: api.test\n\nuser=admin&pass=§1§',
    attackType: 'sniper',
    positionCount: 1,
    payloadSummaries: ['Simple list × 1'],
    matchNames: [],
    extractNames: [],
    showPayloadHits: false,
    startedAt: 1700000000000,
    status: 'running',
    total: 2,
    done: 1,
    errorCount: 0,
    finishReason: null,
    startAbs: 0,
    rowCount: 1,
    trimmedCount: 0,
    storeRequests: true,
    storeResponses: true,
    baseline: true,
    baseRequest: {
      method: 'POST',
      url: 'https://api.test/login?x=1',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'user=admin&pass=§1§'
    },
    ...overrides
  }
}

function result(overrides: Partial<IntruderResultRow> = {}): IntruderResultRow {
  return {
    index: 1,
    payloads: ['123'],
    statusCode: 200,
    length: 5,
    durationMs: 12,
    matches: [],
    extracts: [],
    responseHeaders: { 'Content-Type': 'text/plain' },
    responseBodyBase64: base64('hello'),
    ...overrides
  }
}

describe('buildResultMessage', () => {
  it('从 requestBase64 解析真实攻击请求（含 Host/正文）', () => {
    const raw = 'POST /login?x=1 HTTP/1.1\r\nHost: api.test\r\nContent-Type: application/x-www-form-urlencoded\r\n\r\nuser=admin&pass=123'
    const message = buildResultMessage(result({ requestBase64: base64(raw) }), run())
    expect(message.approximate).toBe(false)
    expect(message.request?.method).toBe('POST')
    expect(message.request?.host).toBe('api.test')
    expect(message.request?.path).toBe('/login?x=1')
    expect(message.request?.url).toBe('https://api.test/login?x=1')
    expect(message.request?.headers?.['Content-Type']).toBe('application/x-www-form-urlencoded')
    expect(message.request?.requestBody).toBe('user=admin&pass=123')
  })

  it('响应按状态码/头/正文组装，正文同时保留 base64', () => {
    const message = buildResultMessage(result({ requestBase64: base64('GET / HTTP/1.1\r\nHost: a\r\n\r\n') }), run())
    expect(message.response?.statusCode).toBe(200)
    expect(message.response?.contentType).toBe('text/plain')
    expect(message.response?.responseBody).toBe('hello')
    expect(message.response?.responseBodyBase64).toBe(base64('hello'))
    expect(message.responseNote).toBeNull()
  })

  it('未记录请求报文时按模板近似展示并给出提示', () => {
    const message = buildResultMessage(
      result(),
      run({ storeRequests: false })
    )
    expect(message.approximate).toBe(true)
    expect(message.request?.method).toBe('POST')
    expect(message.request?.requestBody).toContain('§1§')
    expect(message.requestNote).toContain('未记录请求报文')
  })

  it('关闭 Store responses 时提示响应正文未记录', () => {
    const message = buildResultMessage(
      result({ responseBodyBase64: '', length: 1024 }),
      run({ storeResponses: false })
    )
    expect(message.response?.statusCode).toBe(200)
    expect(message.responseNote).toContain('响应正文未记录')
  })

  it('错误行不产生响应并暴露错误信息', () => {
    const message = buildResultMessage(
      result({ error: 'timeout', statusCode: 0, responseBodyBase64: '' }),
      run()
    )
    expect(message.response).toBeNull()
    expect(message.error).toBe('timeout')
  })

  it('请求报文无法解析时回退模板并标记近似', () => {
    const message = buildResultMessage(
      result({ requestBase64: base64('not-a-valid-request-line') }),
      run()
    )
    expect(message.approximate).toBe(true)
    expect(message.requestNote).toContain('近似展示')
    expect(message.request?.method).toBe('POST')
  })
})
