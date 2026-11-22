import { describe, it, expect } from 'vitest'
import { lineDiff } from './lineDiff'

describe('lineDiff', () => {
  it('全等文本相似度 100%', () => {
    const r = lineDiff('a\nb\nc', 'a\nb\nc')
    expect(r.similarity).toBe(100)
    expect(r.modified).toBe(0)
  })

  it('修改行 = min(added, removed)', () => {
    const r = lineDiff('a\nb\nc', 'a\nx\nc')
    expect(r.added).toBe(1)
    expect(r.removed).toBe(1)
    expect(r.modified).toBe(1)
  })

  it('纯新增行 modified 为 0', () => {
    const r = lineDiff('a', 'a\nb\nc')
    expect(r.added).toBe(2)
    expect(r.removed).toBe(0)
    expect(r.modified).toBe(0)
  })

  it('尾换行产生空行参与对齐', () => {
    const r = lineDiff('a\n', 'a')
    expect(r.rows.length).toBe(2)
    expect(r.added + r.removed).toBe(1)
  })

  it('双空文本为全等', () => {
    const r = lineDiff('', '')
    expect(r.similarity).toBe(100)
    expect(r.rows).toEqual([{ type: 'equal', a: '', b: '', aIndex: 0, bIndex: 0 }])
  })
})
