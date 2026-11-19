import { describe, expect, it } from 'vitest'
import {
  canonicalHeaderName,
  formatHeaderLines,
  formatHeaderValue,
  orderedHeaderEntries,
  requestHeaderLines
} from './httpHeaders'

describe('canonicalHeaderName', () => {
  it('restores common header spelling', () => {
    expect(canonicalHeaderName('host')).toBe('Host')
    expect(canonicalHeaderName('content-type')).toBe('Content-Type')
    expect(canonicalHeaderName('etag')).toBe('ETag')
    expect(canonicalHeaderName('dnt')).toBe('DNT')
    expect(canonicalHeaderName('www-authenticate')).toBe('WWW-Authenticate')
    expect(canonicalHeaderName('sec-websocket-key')).toBe('Sec-WebSocket-Key')
  })

  it('handles acronym tokens in custom headers', () => {
    expect(canonicalHeaderName('x-request-id')).toBe('X-Request-ID')
    expect(canonicalHeaderName('x-api-key')).toBe('X-API-Key')
    expect(canonicalHeaderName('sec-ch-ua')).toBe('Sec-CH-UA')
    expect(canonicalHeaderName('traceparent')).toBe('traceparent')
  })
})

describe('orderedHeaderEntries', () => {
  it('puts Host first followed by preferred headers and alphabetical remainder', () => {
    const headers = {
      'x-z': 'last',
      'content-type': 'text/plain',
      host: 'example.com',
      'user-agent': 'test-agent',
      accept: '*/*',
      'x-a': 'first'
    }
    const names = orderedHeaderEntries(headers).map(([name]) => name)
    expect(names).toEqual(['Host', 'User-Agent', 'Accept', 'Content-Type', 'X-A', 'X-Z'])
  })

  it('joins array values for display', () => {
    expect(formatHeaderValue(['a', 'b'])).toBe('a, b')
    expect(formatHeaderLines({ 'set-cookie': ['a=1', 'b=2'] })).toEqual(['Set-Cookie: a=1, b=2'])
  })
})

describe('requestHeaderLines', () => {
  it('does not duplicate or demote an existing Host header', () => {
    expect(requestHeaderLines({
      host: 'example.com',
      targetPort: 8080,
      headers: { host: 'example.com:8080', accept: '*/*' }
    })).toEqual(['Host: example.com:8080', 'Accept: */*'])
  })

  it('injects Host when the captured headers omit it', () => {
    expect(requestHeaderLines({
      host: '192.168.31.94',
      targetPort: 9527,
      headers: { accept: '*/*' }
    })).toEqual(['Host: 192.168.31.94:9527', 'Accept: */*'])
  })
})
