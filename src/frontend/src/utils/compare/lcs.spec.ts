import { describe, it, expect } from 'vitest'
import { lcsDiff, LCS_MAX_CELLS } from './lcs'

const key = (x: string) => x

describe('lcsDiff', () => {
  it('双空输入返回空', () => {
    expect(lcsDiff([], [], key)).toEqual({ rows: [], degraded: false })
  })

  it('全等序列全部为 equal 且索引对齐', () => {
    const { rows, degraded } = lcsDiff(['a', 'b'], ['a', 'b'], key)
    expect(degraded).toBe(false)
    expect(rows).toEqual([
      { type: 'equal', a: 'a', b: 'a', aIndex: 0, bIndex: 0 },
      { type: 'equal', a: 'b', b: 'b', aIndex: 1, bIndex: 1 },
    ])
  })

  it('全删与全增', () => {
    expect(lcsDiff(['a'], [], key).rows).toEqual([{ type: 'removed', a: 'a', aIndex: 0 }])
    expect(lcsDiff([], ['x'], key).rows).toEqual([{ type: 'added', b: 'x', bIndex: 0 }])
  })

  it('交错增删 op 序列正确', () => {
    const { rows } = lcsDiff(['a', 'b', 'c'], ['a', 'x', 'c'], key)
    expect(rows.map(r => r.type)).toEqual(['equal', 'removed', 'added', 'equal'])
    expect(rows[1]).toMatchObject({ a: 'b', aIndex: 1 })
    expect(rows[2]).toMatchObject({ b: 'x', bIndex: 1 })
  })

  it('重复元素对齐到最优路径', () => {
    const { rows } = lcsDiff(['a', 'a', 'b'], ['a', 'b'], key)
    expect(rows.map(r => r.type)).toEqual(['removed', 'equal', 'equal'])
    expect(rows.filter(r => r.type === 'equal').map(r => r.a)).toEqual(['a', 'b'])
  })

  it('equal 行配对检查双侧（b 中相同行靠前的错配场景）', () => {
    const { rows } = lcsDiff(['b'], ['a', 'b'], key)
    expect(rows).toEqual([
      { type: 'added', b: 'a', bIndex: 0 },
      { type: 'equal', a: 'b', b: 'b', aIndex: 0, bIndex: 1 },
    ])
  })

  it('超上限降级为公共前后缀 + 中间全 changed', () => {
    const size = Math.floor(Math.sqrt(LCS_MAX_CELLS)) + 2
    const a = Array.from({ length: size }, (_, i) => `a${i}`)
    const b = Array.from({ length: size }, (_, i) => (i === size - 1 ? 'zz' : `a${i}`))
    const { rows, degraded } = lcsDiff(a, b, key)
    expect(degraded).toBe(true)
    expect(rows[0]).toMatchObject({ type: 'equal', a: 'a0', b: 'a0' })
    expect(rows.filter(r => r.type === 'removed').map(r => r.a)).toEqual([`a${size - 1}`])
    expect(rows.filter(r => r.type === 'added').map(r => r.b)).toEqual(['zz'])
  })
})
