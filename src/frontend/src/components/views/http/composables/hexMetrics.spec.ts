import { describe, expect, it } from 'vitest'
import { indexAtPosition, metricSpan } from './hexMetrics'

const metrics = [
  { left: 0, width: 12 },
  { left: 18, width: 12 },
  { left: 34, width: 12 }
]

describe('hex rendered metrics', () => {
  it('maps positions inside each byte span', () => {
    expect(indexAtPosition(0, metrics)).toBe(0)
    expect(indexAtPosition(11.9, metrics)).toBe(0)
    expect(indexAtPosition(18, metrics)).toBe(1)
    expect(indexAtPosition(34.5, metrics)).toBe(2)
  })

  it('clamps gaps and positions outside the rendered text', () => {
    expect(indexAtPosition(-4, metrics)).toBe(0)
    expect(indexAtPosition(15, metrics)).toBe(0)
    expect(indexAtPosition(20, metrics)).toBe(1)
    expect(indexAtPosition(100, metrics)).toBe(2)
    expect(indexAtPosition(0, [])).toBeNull()
  })

  it('spans one or multiple byte columns from their rendered bounds', () => {
    expect(metricSpan(metrics, 0, 0)).toEqual({ left: 0, width: 12 })
    expect(metricSpan(metrics, 1, 2)).toEqual({ left: 18, width: 28 })
    expect(metricSpan(metrics, 2, 3)).toBeNull()
  })
})
