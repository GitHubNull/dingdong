// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest'
import type { RequestItem } from '@/services/api'

import { buildCurlCommand, requestBodyBytes, shellSingleQuote } from './curlCommand'

function request(overrides: Partial<RequestItem>): RequestItem {
  return { method: 'GET', url: '', headers: {}, ...overrides } as RequestItem
}

describe('curlCommand', () => {
  it('quotes shell single-quoted values safely', () => {
    expect(shellSingleQuote('abc')).toBe("'abc'")
    expect(shellSingleQuote("it's")).toBe("'it'\\''s'")
  })

  it('builds a full curl with headers, body and skips framing headers', () => {
    const curl = buildCurlCommand(request({
      method: 'POST',
      url: 'https://browser.events.data.msn.cn/OneCollector/1.0?cors=true',
      headers: {
        Host: 'browser.events.data.msn.cn',
        'User-Agent': 'UA/1',
        'Content-Type': 'text/plain;charset=UTF-8',
        Cookie: 'a=1; b=2',
        'Content-Length': '9',
        'Transfer-Encoding': 'chunked'
      },
      requestBody: '{"a":1}',
      requestBodyBase64: 'eyJhIjoxfQ=='
    }))
    expect(curl).toBe(
      "curl -X 'POST' 'https://browser.events.data.msn.cn/OneCollector/1.0?cors=true'" +
      " -H 'Host: browser.events.data.msn.cn'" +
      " -H 'User-Agent: UA/1'" +
      " -H 'Content-Type: text/plain;charset=UTF-8'" +
      " -H 'Cookie: a=1; b=2'" +
      ` --data-raw '{"a":1}'`
    )
  })

  it('keeps a plain GET without headers or body minimal', () => {
    expect(buildCurlCommand(request({ url: 'http://test.com/test.html' })))
      .toBe("curl -X 'GET' 'http://test.com/test.html'")
  })

  it('injects a Host header from request fields when missing', () => {
    const curl = buildCurlCommand(request({
      url: '',
      host: 'example.com',
      path: '/a',
      isTLS: true,
      headers: {}
    }))
    expect(curl).toBe("curl -X 'GET' 'https://example.com/a' -H 'Host: example.com'")
  })

  it("escapes single quotes in header values and body", () => {
    const curl = buildCurlCommand(request({
      method: 'POST',
      url: 'https://api.test/x',
      headers: { 'X-Note': "it's" },
      requestBody: "it's"
    }))
    expect(curl).toContain("-H 'X-Note: it'\\''s'")
    expect(curl).toContain("--data-raw 'it'\\''s'")
  })

  it('joins multi-value headers with comma', () => {
    const curl = buildCurlCommand(request({
      url: 'http://a.test/',
      headers: { 'X-Multi': ['a', 'b'] as unknown as string }
    }))
    expect(curl).toContain("-H 'X-Multi: a, b'")
  })

  it('uses a base64 pipe for binary bodies with NUL or non-UTF-8 bytes', () => {
    const curl = buildCurlCommand(request({
      method: 'POST',
      url: 'https://a.test/upload',
      requestBody: '',
      requestBodyBase64: 'AP8B'
    }))
    expect(curl).toContain("--data-binary @<(printf '%s' 'AP8B' | base64 -d)")
    expect(curl).not.toContain('--data-raw')
  })

  it('decodes base64 body bytes exactly', () => {
    expect(Array.from(requestBodyBytes(request({ requestBodyBase64: 'eyJhIjoxfQ==' }))))
      .toEqual(Array.from(new TextEncoder().encode('{"a":1}')))
  })
})
