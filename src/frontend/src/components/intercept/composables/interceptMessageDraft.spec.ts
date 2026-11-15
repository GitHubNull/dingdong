import { describe, expect, it } from 'vitest'
import {
  bytesEqual,
  buildModifiedRequest,
  buildModifiedResponse,
  toRequestItem,
  toResponseItem,
  type InterceptEntryLike
} from './interceptMessageDraft'

const requestEntry: InterceptEntryLike = {
  id: 'req-1',
  method: 'POST',
  url: 'https://example.com:8443/api/login?next=/home',
  headers: { Host: 'example.com:8443', 'Content-Type': 'application/json' },
  requestBody: '{"user":"a"}',
  timestamp: new Date('2026-11-15T08:00:00Z')
}

describe('toRequestItem', () => {
  it('拆分 url 为 host/path 并标记 TLS 与端口', () => {
    const item = toRequestItem(requestEntry)
    expect(item.method).toBe('POST')
    expect(item.host).toBe('example.com')
    expect(item.path).toBe('/api/login?next=/home')
    expect(item.targetPort).toBe(8443)
    expect(item.isTLS).toBe(true)
    expect(item.url).toBe(requestEntry.url)
  })

  it('http 默认端口 80', () => {
    const item = toRequestItem({ ...requestEntry, url: 'http://example.com/a' })
    expect(item.targetPort).toBe(80)
    expect(item.isTLS).toBe(false)
    expect(item.path).toBe('/a')
  })

  it('非法 url 退化为 host=整串、path=/', () => {
    const item = toRequestItem({ ...requestEntry, url: 'not a url' })
    expect(item.host).toBe('not a url')
    expect(item.path).toBe('/')
  })

  it('body 优先 requestBody，缺省回退 body，contentType 取 content-type 头', () => {
    const item = toRequestItem(requestEntry)
    expect(item.requestBody).toBe('{"user":"a"}')
    expect(item.contentType).toBe('application/json')
    const fallback = toRequestItem({ ...requestEntry, requestBody: undefined, body: 'raw' })
    expect(fallback.requestBody).toBe('raw')
  })

  it('插件已解码时以明文展示', () => {
    const item = toRequestItem({
      ...requestEntry,
      bodyDecoded: true,
      decodedBodyBase64: btoa('{"user":"a"}')
    })
    expect(item.requestBody).toBe('{"user":"a"}')
    expect(item.bodyDecoded).toBe(true)
  })
})

describe('toResponseItem', () => {
  it('填充响应字段，contentType 缺省回退响应头', () => {
    const item = toResponseItem({
      ...requestEntry,
      kind: 'response',
      statusCode: 302,
      responseStatus: '302 Found',
      responseHeaders: { Location: '/ok' },
      responseBody: 'redirecting',
      responseContentType: ''
    })
    expect(item.statusCode).toBe(302)
    expect(item.responseHeaders).toEqual({ Location: '/ok' })
    expect(item.responseBody).toBe('redirecting')
    expect(item.contentType).toBe('')
    const fromHeader = toResponseItem({
      ...requestEntry,
      kind: 'response',
      responseHeaders: { 'Content-Type': 'text/html' },
      responseBody: '<p>x</p>'
    })
    expect(fromHeader.contentType).toBe('text/html')
    expect(fromHeader.responseBody).toBe('<p>x</p>')
  })
})

describe('buildModifiedRequest', () => {
  it('产出 method/url/headers/body/bodyBase64/content_type', () => {
    const payload = buildModifiedRequest({
      ...toRequestItem(requestEntry),
      requestBodyBase64: 'eyJ1c2VyIjoiYSJ9'
    })
    expect(payload.method).toBe('POST')
    expect(payload.url).toBe(requestEntry.url)
    expect(payload.headers).toEqual(requestEntry.headers)
    expect(payload.body).toBe('{"user":"a"}')
    expect(payload.bodyBase64).toBe('eyJ1c2VyIjoiYSJ9')
    expect(payload.content_type).toBe('application/json')
  })

  it('无 content-type 头时不带 content_type 字段', () => {
    const payload = buildModifiedRequest(toRequestItem({
      ...requestEntry,
      headers: { Host: 'example.com' }
    }))
    expect(payload.content_type).toBeUndefined()
  })
})

describe('buildModifiedResponse', () => {
  it('产出 statusCode/headers/body', () => {
    const payload = buildModifiedResponse(toResponseItem({
      ...requestEntry,
      kind: 'response',
      statusCode: 200,
      responseHeaders: { 'Content-Type': 'text/plain' },
      responseBody: 'ok'
    }))
    expect(payload).toEqual({
      statusCode: 200,
      headers: { 'Content-Type': 'text/plain' },
      body: 'ok'
    })
  })
})

describe('bytesEqual', () => {
  it('内容相同即相等，与实例无关', () => {
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true)
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false)
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false)
  })
})
