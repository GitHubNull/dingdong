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

  it('samples every canvas pixel row across all lines, filling short and long content', () => {
    const dense = sampledLineIndices(1000, 100)
    expect(dense).toHaveLength(100)
    expect(dense[0]).toBe(0)
    expect(dense.at(-1)).toBe(999)

    const sparse = sampledLineIndices(256, 600)
    expect(sparse).toHaveLength(600)
    expect(sparse[0]).toBe(0)
    expect(sparse.at(-1)).toBe(255)
    expect(sparse.every((value, index) => index === 0 || value >= sparse[index - 1])).toBe(true)

    const tiny = sampledLineIndices(10, 100)
    expect(tiny).toHaveLength(100)
    expect(tiny[0]).toBe(0)
    expect(tiny.at(-1)).toBe(9)
    expect(new Set(tiny).size).toBe(10)

    expect(sampledLineIndices(0, 100)).toEqual([])
    expect(sampledLineIndices(10, 0)).toEqual([])
    expect(sampledLineIndices(10, 1)).toEqual([0])
  })
})
