import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LISTENER,
  MAX_LISTENERS,
  createListenerDrafts,
  formatListener,
  formatListenerList,
  mergeProxyStatusEvent,
  normalizeHost,
  sameListeners,
  validateListenerDrafts
} from './proxyListeners'

describe('normalizeHost', () => {
  it('accepts IPv4 literals', () => {
    expect(normalizeHost('127.0.0.1')).toBe('127.0.0.1')
    expect(normalizeHost(' 0.0.0.0 ')).toBe('0.0.0.0')
    expect(normalizeHost('192.168.1.300')).toBeNull()
    expect(normalizeHost('1.2.3')).toBeNull()
  })

  it('normalizes bracketed and expanded IPv6 literals', () => {
    expect(normalizeHost('[::1]')).toBe('::1')
    expect(normalizeHost('0:0:0:0:0:0:0:1')).toBe('::1')
    expect(normalizeHost('fe80::1')).toBe('fe80::1')
  })

  it('rejects hostnames and empty values', () => {
    expect(normalizeHost('example.com')).toBeNull()
    expect(normalizeHost('')).toBeNull()
    expect(normalizeHost('::gg')).toBeNull()
  })
})

describe('validateListenerDrafts', () => {
  it('accepts multiple specific addresses on the same port', () => {
    const result = validateListenerDrafts([
      { host: '127.0.0.1', port: '8888' },
      { host: '192.168.1.5', port: '8888' }
    ])
    expect(result.error).toBeNull()
    expect(result.listeners).toEqual([
      { host: '127.0.0.1', port: 8888 },
      { host: '192.168.1.5', port: 8888 }
    ])
  })

  it('rejects duplicate and wildcard-conflicting entries', () => {
    expect(validateListenerDrafts([
      { host: '127.0.0.1', port: '8888' },
      { host: '127.0.0.1', port: '8888' }
    ]).error).toContain('重复')

    expect(validateListenerDrafts([
      { host: '0.0.0.0', port: '8888' },
      { host: '127.0.0.1', port: '8888' }
    ]).error).toContain('通配')

    expect(validateListenerDrafts([
      { host: '127.0.0.1', port: '8888' },
      { host: '::', port: '8888' }
    ]).error).toContain('通配')
  })

  it('accepts ports emitted as numbers by number inputs', () => {
    const result = validateListenerDrafts([
      { host: '0.0.0.0', port: 8888 },
      { host: '127.0.0.1', port: 8889 }
    ])
    expect(result.error).toBeNull()
    expect(result.listeners).toEqual([
      { host: '0.0.0.0', port: 8888 },
      { host: '127.0.0.1', port: 8889 }
    ])
  })

  it('rejects empty, oversized and malformed drafts', () => {
    expect(validateListenerDrafts([]).error).toContain('至少')

    const tooMany = Array.from({ length: MAX_LISTENERS + 1 }, (_, index) => ({
      host: '127.0.0.1',
      port: String(9000 + index)
    }))
    expect(validateListenerDrafts(tooMany).error).toContain(String(MAX_LISTENERS))

    expect(validateListenerDrafts([{ host: 'localhost', port: '8888' }]).error).toContain('地址')
    expect(validateListenerDrafts([{ host: '127.0.0.1', port: '0' }]).error).toContain('端口')
    expect(validateListenerDrafts([{ host: '127.0.0.1', port: '65536' }]).error).toContain('端口')
    expect(validateListenerDrafts([{ host: '127.0.0.1', port: '8a' }]).error).toContain('端口')
  })
})

describe('listener helpers', () => {
  it('creates drafts from configured listeners with a default fallback', () => {
    expect(createListenerDrafts([])).toEqual([{ host: '0.0.0.0', port: '8888' }])
    expect(createListenerDrafts([DEFAULT_LISTENER])).toEqual([{ host: '0.0.0.0', port: '8888' }])
  })

  it('formats IPv4 and IPv6 listeners', () => {
    expect(formatListener({ host: '0.0.0.0', port: 8888 })).toBe('0.0.0.0:8888')
    expect(formatListener({ host: '::1', port: 8899 })).toBe('[::1]:8899')
    expect(formatListenerList([
      { host: '0.0.0.0', port: 8888 },
      { host: '::1', port: 8899 }
    ])).toBe('0.0.0.0:8888、[::1]:8899')
  })

  it('compares listener lists in order', () => {
    const base = [{ host: '0.0.0.0', port: 8888 }]
    expect(sameListeners(base, [{ host: '0.0.0.0', port: 8888 }])).toBe(true)
    expect(sameListeners(base, [{ host: '0.0.0.0', port: 8889 }])).toBe(false)
    expect(sameListeners(base, [...base, { host: '127.0.0.1', port: 8899 }])).toBe(false)
  })
})

describe('mergeProxyStatusEvent', () => {
  it('keeps capture count and marks listeners when the event omits them', () => {
    const previous = {
      running: true,
      port: 8888,
      captureCount: 31,
      startTime: '2026-10-31T00:00:00Z',
      listeners: [{ host: '0.0.0.0', port: 8888, running: true }]
    }
    const merged = mergeProxyStatusEvent(previous, { running: false, port: 0 })
    expect(merged.running).toBe(false)
    expect(merged.captureCount).toBe(31)
    expect(merged.port).toBe(0)
    expect(merged.startTime).toBeNull()
    expect(merged.listeners).toEqual([{ host: '0.0.0.0', port: 8888, running: false }])
  })

  it('uses event listeners and port when provided', () => {
    const merged = mergeProxyStatusEvent(null, {
      running: true,
      port: 8889,
      listeners: [
        { host: '0.0.0.0', port: 8888, running: true },
        { host: '127.0.0.1', port: 8889, running: true }
      ]
    })
    expect(merged.captureCount).toBe(0)
    expect(merged.port).toBe(8889)
    expect(merged.listeners).toHaveLength(2)
  })
})
