import { describe, expect, it } from 'vitest'
import type { RequestItem } from '../../../services/api'
import {
  buildMessageBytes,
  bytesToBodyString,
  bodyStringToBytes,
  parseMessageBytes
} from './messageBytes'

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
