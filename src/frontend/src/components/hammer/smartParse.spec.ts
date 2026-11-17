import { describe, expect, it } from 'vitest'

import { parsePastedRequest } from './smartParse'

describe('parsePastedRequest', () => {
  it('returns null for empty and unrecognized input', () => {
    expect(parsePastedRequest('')).toBeNull()
    expect(parsePastedRequest('   ')).toBeNull()
    expect(parsePastedRequest('hello world')).toBeNull()
  })

  it('passes through a raw HTTP request with CRLF normalization', () => {
    const raw = 'GET /api HTTP/1.1\nHost: example.com\n\n'
    expect(parsePastedRequest(raw)).toBe('GET /api HTTP/1.1\r\nHost: example.com\r\n\r\n')
  })

  it('parses a simple GET curl command', () => {
    const parsed = parsePastedRequest("curl 'http://example.com/api?id=1'")
    expect(parsed).toBe('GET http://example.com/api?id=1 HTTP/1.1\r\n\r\n')
  })

  it('parses curl with method, headers and body', () => {
    const parsed = parsePastedRequest(
      `curl -X POST 'http://example.com/login' -H 'Content-Type: application/json' -H 'Cookie: a=1' -d '{"u":"x"}'`
    )
    expect(parsed).toBe(
      [
        'POST http://example.com/login HTTP/1.1',
        'Content-Type: application/json',
        'Cookie: a=1',
        '',
        '{"u":"x"}'
      ].join('\r\n')
    )
  })

  it('supports --url and long flag forms', () => {
    const parsed = parsePastedRequest(
      `curl --url http://example.com/a --request PUT --data-raw 'k=v'`
    )
    expect(parsed).toContain('PUT http://example.com/a HTTP/1.1')
    expect(parsed).toContain('k=v')
  })

  it('adds a default content type for form bodies without one', () => {
    const parsed = parsePastedRequest(`curl -d 'a=1&b=2' http://example.com/form`)
    expect(parsed).toContain('POST http://example.com/form HTTP/1.1')
    expect(parsed).toContain('Content-Type: application/x-www-form-urlencoded')
  })

  it('skips unknown flags and their values', () => {
    const parsed = parsePastedRequest(
      `curl -sk --compressed -H 'Host: example.com' http://example.com/`
    )
    expect(parsed).toBe('GET http://example.com/ HTTP/1.1\r\nHost: example.com\r\n\r\n')
  })
})
