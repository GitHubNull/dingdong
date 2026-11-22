import { describe, it, expect } from 'vitest'
import { tokenizeWords, wordDiff } from './wordDiff'

describe('tokenizeWords', () => {
  it('拼接所有 token 还原原文（含连续空白）', () => {
    const text = 'GET  /api/v1?id=1  HTTP/1.1\nHost: example.com'
    const tokens = tokenizeWords(text)
    expect(tokens.map(t => t.text).join('')).toBe(text)
  })

  it('token 偏移与原文一致', () => {
    const tokens = tokenizeWords('ab cd')
    expect(tokens[2]).toEqual({ text: 'cd', start: 3, end: 5 })
  })
})

describe('wordDiff', () => {
  it('全等文本相似度 100%', () => {
    const r = wordDiff('hello world', 'hello world')
    expect(r.similarity).toBe(100)
    expect(r.added).toBe(0)
    expect(r.removed).toBe(0)
    expect(r.rows.every(x => x.type === 'equal')).toBe(true)
  })

  it('无公共词相似度 0（分隔符不计入词）', () => {
    const r = wordDiff('aaa\nbbb', 'ccc ddd')
    expect(r.similarity).toBe(0)
    expect(r.added).toBe(3)
    expect(r.removed).toBe(3)
  })

  it('差异词的行列与类型正确', () => {
    const r = wordDiff('name=alice age=20', 'name=bob age=20')
    expect(r.rows.map(x => x.type)).toEqual(['removed', 'added', 'equal', 'equal'])
    expect(r.rows[0].a?.text).toBe('name=alice')
    expect(r.rows[1].b?.text).toBe('name=bob')
    expect(r.rows[3].a?.text).toBe('age=20')
  })

  it('空文本与空文本为全等', () => {
    const r = wordDiff('', '')
    expect(r.similarity).toBe(100)
    expect(r.rows.length).toBe(0)
  })
})
