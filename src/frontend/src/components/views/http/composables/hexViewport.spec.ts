import { describe, expect, it } from 'vitest'
import { computeHexVisibleRange, hexLineScrollTop } from './hexViewport'

describe('hex virtual viewport', () => {
  const base = {
    scrollTop: 0,
    viewportHeight: 600,
    rowHeight: 18,
    headerHeight: 18,
    totalLines: 1000,
    overscan: 10
  }

  it('renders only the visible window plus overscan', () => {
    const top = computeHexVisibleRange(base)
    expect(top.start).toBe(0)
    expect(top.end).toBe(45)

    const middle = computeHexVisibleRange({ ...base, scrollTop: 18 * 500 })
    expect(middle.start).toBe(489)
    expect(middle.end).toBe(544)
    expect(middle.start).toBeLessThanOrEqual(500)
    expect(middle.end).toBeGreaterThanOrEqual(533)
  })

  it('clamps at the end of the document', () => {
    const bottom = computeHexVisibleRange({ ...base, scrollTop: 18 + 1000 * 18 - 600 })
    expect(bottom.end).toBe(1000)
    expect(bottom.start).toBeLessThan(1000)
    expect(bottom.start).toBeGreaterThan(940)
  })

  it('handles empty and degenerate inputs', () => {
    expect(computeHexVisibleRange({ ...base, totalLines: 0 })).toEqual({ start: 0, end: 0 })
    expect(computeHexVisibleRange({ ...base, rowHeight: 0 })).toEqual({ start: 0, end: 0 })
    expect(computeHexVisibleRange({ ...base, viewportHeight: 0, overscan: 2 })).toEqual({ start: 0, end: 3 })
  })

  it('computes a centered scroll target for a line', () => {
    expect(hexLineScrollTop(500, 18, 18, 600)).toBe(18 + 500 * 18 - (600 - 18) / 2)
    expect(hexLineScrollTop(0, 18, 18, 600)).toBe(0)
  })
})
