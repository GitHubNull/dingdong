import { describe, expect, it } from 'vitest'
import type { ComparerItem } from '@/stores/comparer'
import { computeAutoScrollDelta, computeDropIndex, resolveDragIds } from './useItemListDnd'

function item(id: number): ComparerItem {
  return { id, label: `item-${id}`, text: '', bytes: new Uint8Array(), source: 'paste', truncated: false, byteLength: 0, ts: 0 }
}

describe('useItemListDnd 纯函数', () => {
  it('resolveDragIds：按下未选中条只拖该条', () => {
    const items = [item(1), item(2), item(3)]
    expect(resolveDragIds(2, new Set([1, 3]), items)).toEqual([2])
  })

  it('resolveDragIds：按下已选中条按视觉顺序拖整块', () => {
    const items = [item(1), item(2), item(3), item(4)]
    expect(resolveDragIds(3, new Set([4, 2, 3]), items)).toEqual([2, 3, 4])
  })

  it('computeDropIndex：按行中点定位插入点', () => {
    const rows = [
      { top: 0, height: 24 },
      { top: 24, height: 24 },
      { top: 48, height: 24 }
    ]
    expect(computeDropIndex(rows, 5)).toBe(0)
    expect(computeDropIndex(rows, 13)).toBe(1)
    expect(computeDropIndex(rows, 40)).toBe(2)
    expect(computeDropIndex(rows, 70)).toBe(3)
    expect(computeDropIndex([], 10)).toBe(0)
  })

  it('computeAutoScrollDelta：仅在上下边缘热区滚动且越靠近边缘越快', () => {
    expect(computeAutoScrollDelta(150, 100, 300)).toBe(0)
    expect(computeAutoScrollDelta(132, 100, 300)).toBe(0)
    expect(computeAutoScrollDelta(268, 100, 300)).toBe(0)
    expect(computeAutoScrollDelta(120, 100, 300)).toBeLessThan(0)
    expect(computeAutoScrollDelta(100, 100, 300)).toBeLessThan(computeAutoScrollDelta(120, 100, 300))
    expect(computeAutoScrollDelta(280, 100, 300)).toBeGreaterThan(0)
    expect(computeAutoScrollDelta(300, 100, 300)).toBeGreaterThan(computeAutoScrollDelta(280, 100, 300))
    expect(computeAutoScrollDelta(100, 100, 100)).toBe(0)
  })
})
