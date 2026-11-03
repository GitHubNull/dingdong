import { describe, expect, it } from 'vitest'

import { formatSource } from './sourceLabel'

describe('formatSource', () => {
  it('maps known sources to friendly labels', () => {
    expect(formatSource(undefined)).toBe('代理')
    expect(formatSource('')).toBe('代理')
    expect(formatSource('proxy')).toBe('代理')
    expect(formatSource('replay')).toBe('重放')
    expect(formatSource('plugin:scanner')).toBe('插件:scanner')
  })

  it('is case-insensitive on the plugin prefix', () => {
    expect(formatSource('Plugin:Demo')).toBe('插件:Demo')
  })

  it('returns unknown values verbatim', () => {
    expect(formatSource('websocket')).toBe('websocket')
    expect(formatSource('custom')).toBe('custom')
  })
})
