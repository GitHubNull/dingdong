import { describe, expect, it } from 'vitest'
import type { RequestItem } from '../../../services/api'
import {
  buildMessageBytes,
  bytesToBodyString,
  bodyStringToBytes,
  parseMessageBytes,
  textToMessageBytes
} from './messageBytes'
import { buildMessageContent } from './useMessageContent'

function request(overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: 1,
    dataSequence: 1,
    method: 'POST',
    host: 'example.com',
    targetPort: 80,
    url: 'http://example.com/upload',
    path: '/upload',
    statusCode: 200,
    dateTime: new Date('2026-01-01'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: true,
    hasResponse: true,
    isModified: false,
    isTLS: false,
    timestamp: new Date('2026-01-01'),
    duration: 0,
    headers: { Host: 'example.com', 'Content-Type': 'text/plain' },
    requestBody: 'hello',
    responseHeaders: { 'Content-Type': 'text/plain' },
    responseBody: 'ok',
    ...overrides
  }
}

describe('message byte editing', () => {
  it('builds text message bytes with the body offset at the blank line', () => {
    const raw = buildMessageBytes(request(), 'request')
    const text = new TextDecoder().decode(raw.bytes)
    expect(text).toBe('POST /upload HTTP/1.1\r\nHost: example.com\r\nContent-Type: text/plain\r\n\r\nhello')
    expect(text.slice(raw.bodyOffset)).toBe('hello')
  })

  it('decodes and re-encodes binary bodies without losing bytes', () => {
    const body = new Uint8Array([0, 1, 2, 255])
    const encoded = bytesToBodyString(body, 'application/octet-stream')
    expect(bodyStringToBytes(encoded, 'application/octet-stream')).toEqual(body)
    const raw = buildMessageBytes(request({
      headers: { 'Content-Type': 'application/octet-stream' },
      requestBody: encoded
    }), 'request')
    expect(Array.from(raw.bytes.subarray(raw.bodyOffset))).toEqual([0, 1, 2, 255])
  })

  it('keeps the query string and canonical headers for a captured request', () => {
    const captured = request({
      method: 'GET',
      url: 'http://192.168.31.94:9527/api/user/profile?id=1',
      path: '/api/user/profile',
      headers: {
        host: '192.168.31.94:9527',
        'user-agent': 'test-agent',
        'accept-language': 'zh-CN'
      },
      requestBody: ''
    })
    const raw = buildMessageBytes(captured, 'request')
    const text = new TextDecoder().decode(raw.bytes)
    expect(text).toBe([
      'GET /api/user/profile?id=1 HTTP/1.1',
      'Host: 192.168.31.94:9527',
      'User-Agent: test-agent',
      'Accept-Language: zh-CN',
      '',
      ''
    ].join('\r\n'))
    expect(text.slice(raw.bodyOffset)).toBe('')
    expect(buildMessageContent(captured, 'request').split('\r\n')[0])
      .toBe('GET /api/user/profile?id=1 HTTP/1.1')
  })

  it('round-trips an edited query string without duplicating it', () => {
    const original = request({
      method: 'GET',
      url: 'http://example.com/api/user/profile?id=1',
      path: '/api/user/profile',
      requestBody: ''
    })
    const edited = 'GET /api/user/profile?id=2 HTTP/1.1\r\nHost: example.com\r\n\r\n'
    const parsed = parseMessageBytes(original, 'request', textToMessageBytes(edited))
    expect(parsed?.path).toBe('/api/user/profile?id=2')
    expect(parsed?.url).toBe('http://example.com/api/user/profile?id=2')
    expect(parsed?.hasParams).toBe(true)
    const rebuilt = new TextDecoder().decode(buildMessageBytes(parsed, 'request').bytes)
    expect(rebuilt).toContain('GET /api/user/profile?id=2 HTTP/1.1')
    expect(rebuilt).not.toContain('??')
  })

  it('parses edited request bytes back into a request item', () => {
    const original = request()
    const raw = buildMessageBytes(original, 'request')
    const edited = raw.bytes.slice()
    edited[raw.bodyOffset] = 'c'.charCodeAt(0)
    const parsed = parseMessageBytes(original, 'request', edited)
    expect(parsed?.requestBody).toBe('cello')
    expect(parsed?.method).toBe('POST')
    expect(parsed?.path).toBe('/upload')
    expect(parsed?.headers?.Host).toBe('example.com')
  })

  it('preserves arbitrary bytes for text content types across rebuilds', () => {
    const original = request()
    const raw = buildMessageBytes(original, 'request')
    const edited = raw.bytes.slice()
    edited[raw.bodyOffset] = 255
    const parsed = parseMessageBytes(original, 'request', edited)
    expect(parsed?.requestBodyBase64).toBeDefined()
    const rebuilt = buildMessageBytes(parsed, 'request')
    expect(rebuilt.bytes[rebuilt.bodyOffset]).toBe(255)
  })

  it('parses edited response bytes and preserves binary payloads', () => {
    const original = request({
      responseHeaders: { 'Content-Type': 'application/octet-stream' },
      responseBody: 'AAEC/w=='
    })
    const raw = buildMessageBytes(original, 'response')
    const edited = raw.bytes.slice()
    edited[raw.bodyOffset] = 9
    const parsed = parseMessageBytes(original, 'response', edited)
    expect(parsed?.statusCode).toBe(200)
    expect(parsed?.responseBody).toBe('CQEC/w==')
  })

  it('rejects malformed head bytes', () => {
    const original = request()
    const corrupted = new TextEncoder().encode('not http\r\n\r\nbody')
    expect(parseMessageBytes(original, 'request', corrupted)).toBeNull()
  })
})

describe('editor text to wire bytes', () => {
  it('normalizes LF and CR line endings to CRLF', () => {
    const text = new TextDecoder().decode(textToMessageBytes('a\nb\r\nc\rd'))
    expect(text).toBe('a\r\nb\r\nc\r\nd')
  })

  it('keeps a trailing blank line', () => {
    const text = new TextDecoder().decode(textToMessageBytes('a\n'))
    expect(text).toBe('a\r\n')
  })

  it('parses an edited header line back into host, url and body', () => {
    const original = request()
    const edited = 'POST /upload HTTP/1.1\nHost: edited.example.com\nContent-Type: text/plain\n\nhello\nworld'
    const parsed = parseMessageBytes(original, 'request', textToMessageBytes(edited))
    expect(parsed?.host).toBe('edited.example.com')
    expect(parsed?.url).toBe('http://edited.example.com/upload')
    expect(parsed?.path).toBe('/upload')
    expect(parsed?.headers?.Host).toBe('edited.example.com')
    expect(parsed?.requestBody).toBe('hello\r\nworld')
  })

  it('keeps host free of port and carries it in targetPort and url', () => {
    const original = request()
    const edited = 'GET /api/products HTTP/1.1\nHost: 127.0.0.1:18080\n\n'
    const parsed = parseMessageBytes(original, 'request', textToMessageBytes(edited))
    expect(parsed?.host).toBe('127.0.0.1')
    expect(parsed?.targetPort).toBe(18080)
    expect(parsed?.url).toBe('http://127.0.0.1:18080/api/products')
  })

  it('round-trips built message bytes through editor text', () => {
    const original = request()
    const raw = buildMessageBytes(original, 'request')
    const editorText = new TextDecoder().decode(raw.bytes).replace(/\r\n/g, '\n')
    const parsed = parseMessageBytes(original, 'request', textToMessageBytes(editorText))
    expect(parsed?.method).toBe('POST')
    expect(parsed?.path).toBe('/upload')
    expect(parsed?.requestBody).toBe('hello')
  })

  it('parses an edited response status line', () => {
    const original = request()
    const edited = 'HTTP/1.1 404 Not Found\nContent-Type: text/plain\n\nmissing'
    const parsed = parseMessageBytes(original, 'response', textToMessageBytes(edited))
    expect(parsed?.statusCode).toBe(404)
    expect(parsed?.responseBody).toBe('missing')
  })

  it('displays a body-less message with a real blank separator line', () => {
    const raw = buildMessageContent(request({ method: 'GET', requestBody: '' }), 'request')
    expect(raw.endsWith('\r\n\r\n')).toBe(true)
    const parsed = parseMessageBytes(
      request({ method: 'GET', requestBody: '' }),
      'request',
      textToMessageBytes(raw)
    )
    expect(parsed?.path).toBe('/upload')
    expect(parsed?.requestBody).toBe('')
  })
})

describe('edited charset rewrite', () => {
  const gbkEdited = 'POST /upload HTTP/1.1\r\nHost: example.com\r\nContent-Type: application/json; charset=gbk\r\n\r\n{"a":"中文"}'

  it('rewrites non-UTF-8 charset to utf-8 for text-editor edits', () => {
    const parsed = parseMessageBytes(request(), 'request', textToMessageBytes(gbkEdited), { textEncoded: true })
    expect(parsed?.headers?.['Content-Type']).toBe('application/json; charset=utf-8')
    expect(parsed?.requestBody).toBe('{"a":"中文"}')
  })

  it('keeps declared charset for raw hex-byte edits', () => {
    const parsed = parseMessageBytes(request(), 'request', textToMessageBytes(gbkEdited))
    expect(parsed?.headers?.['Content-Type']).toBe('application/json; charset=gbk')
  })

  it('appends charset=utf-8 when undeclared body bytes are not valid UTF-8', () => {
    const head = new TextEncoder().encode('POST /upload HTTP/1.1\r\nHost: example.com\r\nContent-Type: text/plain\r\n\r\n')
    const body = new Uint8Array([0xd6, 0xd0])
    const bytes = new Uint8Array(head.length + body.length)
    bytes.set(head)
    bytes.set(body, head.length)
    const parsed = parseMessageBytes(request(), 'request', bytes, { textEncoded: true })
    expect(parsed?.headers?.['Content-Type']).toBe('text/plain; charset=utf-8')
  })

  it('leaves binary content types without charset untouched', () => {
    const edited = 'POST /upload HTTP/1.1\r\nHost: example.com\r\nContent-Type: application/octet-stream\r\n\r\nAAEC/w=='
    const parsed = parseMessageBytes(request(), 'request', textToMessageBytes(edited), { textEncoded: true })
    expect(parsed?.headers?.['Content-Type']).toBe('application/octet-stream')
  })
})
