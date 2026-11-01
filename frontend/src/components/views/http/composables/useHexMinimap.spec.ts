import { describe, expect, it } from 'vitest'
import {
  calculateMinimapViewport,
  sampledLineIndices,
  scrollTopFromMinimapPointer
} from './useHexMinimap'

const metrics = { scrollTop: 400, clientHeight: 200, scrollHeight: 1000 }

describe('Hex minimap navigation', () => {
  it('maps the visible viewport to the track', () => {
    expect(calculateMinimapViewport(metrics, 200)).toEqual({ top: 80, height: 40 })
    expect(calculateMinimapViewport({ ...metrics, scrollTop: 0 }, 200).top).toBe(0)
    expect(calculateMinimapViewport({ ...metrics, scrollTop: 800 }, 200).top).toBe(160)
  })

  it('uses a minimum viewport height and fills a non-overflowing track', () => {
    expect(calculateMinimapViewport({ scrollTop: 0, clientHeight: 1, scrollHeight: 100000 }, 100).height).toBe(14)
    expect(calculateMinimapViewport({ scrollTop: 0, clientHeight: 100, scrollHeight: 100 }, 80))
      .toEqual({ top: 0, height: 80 })
  })

  it('maps pointer positions to clamped scroll positions', () => {
    expect(scrollTopFromMinimapPointer(0, 200, metrics)).toBe(0)
    expect(scrollTopFromMinimapPointer(100, 200, metrics)).toBe(400)
    expect(scrollTopFromMinimapPointer(200, 200, metrics)).toBe(800)
    expect(scrollTopFromMinimapPointer(-20, 200, metrics)).toBe(0)
    expect(scrollTopFromMinimapPointer(500, 200, metrics)).toBe(800)
  })

  it('samples long content to the available pixels', () => {
    const indices = sampledLineIndices(1000, 100)
    expect(indices).toHaveLength(100)
    expect(indices[0]).toBe(0)
    expect(indices.at(-1)).toBe(999)
    expect(sampledLineIndices(0, 100)).toEqual([])
    expect(sampledLineIndices(10, 100)).toHaveLength(10)
  })
})
