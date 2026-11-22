import { describe, it, expect } from 'vitest'
import { byteDiff, bytesToHexRows } from './byteDiff'

const enc = (s: string) => new TextEncoder().encode(s)

describe('byteDiff', () => {
  it('完全相等：无差异区间，相似度 100', () => {
    const r = byteDiff(enc('hello'), enc('hello'))
    expect(r.changedA).toEqual([])
    expect(r.changedB).toEqual([])
    expect(r.similarity).toBe(100)
    expect(r.prefixLen).toBe(5)
  })

  it('仅中间一字节不同：单一差异区间', () => {
    const r = byteDiff(enc('abcXefg'), enc('abcYefg'))
    expect(r.prefixLen).toBe(3)
    expect(r.suffixLen).toBe(3)
    expect(r.changedA).toEqual([{ start: 3, end: 4 }])
    expect(r.changedB).toEqual([{ start: 3, end: 4 }])
    expect(r.similarity).toBeCloseTo((6 / 7) * 100, 4)
  })

  it('插入形态：B 多出区间、A 无变化', () => {
    const r = byteDiff(enc('ac'), enc('abc'))
    expect(r.changedA).toEqual([])
    expect(r.changedB).toEqual([{ start: 1, end: 2 }])
  })

  it('删除形态：A 多出区间、B 无变化', () => {
    const r = byteDiff(enc('abc'), enc('ac'))
    expect(r.changedA).toEqual([{ start: 1, end: 2 }])
    expect(r.changedB).toEqual([])
  })

  it('双空输入', () => {
    const r = byteDiff(new Uint8Array(0), new Uint8Array(0))
    expect(r.similarity).toBe(100)
    expect(r.changedA).toEqual([])
    expect(r.changedB).toEqual([])
  })

  it('utf8 多字节序列按字节对齐（巧合字节进入 LCS 属正常）', () => {
    const r = byteDiff(enc('你好世界'), enc('你好程序'))
    expect(r.prefixLen).toBe(6)
    expect(r.suffixLen).toBe(0)
    expect(r.changedA).toEqual([{ start: 6, end: 9 }, { start: 10, end: 12 }])
    expect(r.changedB).toEqual([{ start: 7, end: 12 }])
  })

  it('中段多处分散差异产生多个区间', () => {
    const r = byteDiff(enc('aXbXc'), enc('aYbYc'))
    expect(r.changedA).toEqual([{ start: 1, end: 2 }, { start: 3, end: 4 }])
    expect(r.changedB).toEqual([{ start: 1, end: 2 }, { start: 3, end: 4 }])
  })
})

describe('bytesToHexRows', () => {
  it('按 16 字节分行并标记差异', () => {
    const bytes = new Uint8Array([0x41, 0x42, 0x00, 0x7f, ...new Array(12).fill(0x43)])
    const rows = bytesToHexRows(bytes, [{ start: 1, end: 3 }])
    expect(rows.length).toBe(1)
    expect(rows[0].offset).toBe(0)
    expect(rows[0].cells.map(c => c.byte)).toEqual(Array.from(bytes))
    expect(rows[0].cells.map(c => c.changed)).toEqual([false, true, true, false, ...new Array(12).fill(false)])
    expect(rows[0].ascii).toBe('AB..' + 'C'.repeat(12))
  })

  it('超长字节跨多行', () => {
    const rows = bytesToHexRows(new Uint8Array(40), [])
    expect(rows.length).toBe(3)
    expect(rows[1].offset).toBe(16)
    expect(rows[2].cells.length).toBe(8)
  })
})
