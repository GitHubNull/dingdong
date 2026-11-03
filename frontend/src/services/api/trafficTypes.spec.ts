import { describe, expect, it } from 'vitest'
import {
  defaultCaptureFilter,
  defaultTrafficConfig,
  mapTrafficEntry,
  mapTrafficPage,
  normalizeCaptureFilter,
  normalizeTrafficConfig
} from './trafficTypes'

describe('traffic config normalization', () => {
  it('normalizes capture filter fields and drops invalid values', () => {
    const filter = normalizeCaptureFilter({
      source: 'replay',
      methods: [' post ', 'GET', '', 42],
      hostInclude: ' api.example ',
      extensions: [' js', ''],
      onlyWithParams: 'yes',
      statusExpression: '200-299'
    })
    expect(filter.source).toBe('')
    expect(filter.methods).toEqual(['POST', 'GET'])
    expect(filter.hostInclude).toBe(' api.example ')
    expect(filter.extensions).toEqual(['js'])
    expect(filter.onlyWithParams).toBe(false)
    expect(filter.statusExpression).toBe('200-299')
  })

  it('defaults recording to on and falls back to the current version', () => {
    const config = normalizeTrafficConfig({ version: 0, filter: { source: 'websocket' } })
    expect(config.recording).toBe(true)
    expect(config.version).toBe(1)
    expect(config.filter.source).toBe('websocket')

    const paused = normalizeTrafficConfig({ version: 1, recording: false, filter: null })
    expect(paused.recording).toBe(false)
    expect(paused.filter).toEqual(defaultCaptureFilter())
    expect(defaultTrafficConfig().recording).toBe(true)
  })
})

describe('traffic page mapping', () => {
  it('maps DTO items and keeps pagination metadata', () => {
    const page = mapTrafficPage({
      items: [
        {
          id: 5,
          method: 'GET',
          url: 'https://example.com/a',
          host: 'example.com',
          path: '/a',
          source: 'websocket',
          logger_captured: true
        }
      ],
      total: 9,
      hasMore: true
    })
    expect(page.total).toBe(9)
    expect(page.hasMore).toBe(true)
    expect(page.items[0]?.source).toBe('websocket')
    expect(page.items[0]?.loggerCaptured).toBe(true)
  })

  it('falls back to loaded length and ignores valueless entries', () => {
    const page = mapTrafficPage({ items: [{ id: 1 }, {}], total: 'x' })
    expect(page.total).toBe(2)
    expect(page.hasMore).toBe(false)
    expect(mapTrafficEntry(null)).toBeNull()
    expect(mapTrafficEntry({})).toBeNull()
  })
})
