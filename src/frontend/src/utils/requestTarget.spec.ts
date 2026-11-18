import { describe, expect, it } from 'vitest'
import { absoluteUrl, hostWithTarget, requestTarget } from './requestTarget'

describe('requestTarget', () => {
  it('keeps the query string from an absolute captured URL', () => {
    expect(requestTarget({
      url: 'http://192.168.31.94:9527/api/user/profile?id=1',
      path: '/api/user/profile'
    })).toBe('/api/user/profile?id=1')
  })

  it('recovers a legacy query stored only in path', () => {
    expect(requestTarget({
      url: 'http://example.com/api/user/profile',
      path: '/api/user/profile?id=1'
    })).toBe('/api/user/profile?id=1')
  })

  it('handles relative targets, hashes and empty input', () => {
    expect(requestTarget({ url: '/a?x=1#section' })).toBe('/a?x=1')
    expect(requestTarget({ url: 'http://example.com/a#section' })).toBe('/a')
    expect(requestTarget({})).toBe('/')
    expect(requestTarget({ path: '*' })).toBe('*')
  })

  it('accepts a full URL stored in path', () => {
    expect(requestTarget({ path: 'https://example.com/a?b=1' })).toBe('/a?b=1')
  })

  it('returns the origin-form target for an absolute request line', () => {
    expect(requestTarget({ url: 'http://example.com:8080/upload?x=1' })).toBe('/upload?x=1')
  })
})

describe('hostWithTarget', () => {
  it('prefers the Host header including its port', () => {
    expect(hostWithTarget({
      url: 'http://example.com/api',
      headers: { host: '192.168.31.94:9527' }
    })).toBe('192.168.31.94:9527/api')
  })

  it('falls back to host and non-default port', () => {
    expect(hostWithTarget({
      host: 'example.com',
      targetPort: 8080,
      path: '/api?x=1'
    })).toBe('example.com:8080/api?x=1')
  })
})

describe('absoluteUrl', () => {
  it('keeps an absolute URL and its query unchanged', () => {
    expect(absoluteUrl({ url: 'https://example.com/a?b=1' })).toBe('https://example.com/a?b=1')
  })

  it('assembles an absolute URL from host and target', () => {
    expect(absoluteUrl({
      host: 'example.com',
      targetPort: 443,
      isTLS: true,
      path: '/a?b=1'
    })).toBe('https://example.com/a?b=1')
  })
})
