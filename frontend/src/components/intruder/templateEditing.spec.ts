import { describe, expect, it } from 'vitest'

import { addMarkAtSelection, autoMarkTemplate } from './templateEditing'
import { clearMarkers, positionLabels, scanTemplate, stripMarkers } from './templateMarkers'

describe('scanTemplate', () => {
  it('成对 § 成位置，未成对 § 按字面保留', () => {
    const scan = scanTemplate('GET §url§\nX: §v§\n§orphan')
    expect(scan.clean).toBe('GET url\nX: v\n§orphan')
    expect(scan.pairs).toHaveLength(2)
    expect(scan.pairs[0].start).toBe(4)
  })

  it('处理空位置与相邻位置', () => {
    const scan = scanTemplate('§§§a§')
    expect(scan.clean).toBe('a')
    expect(scan.pairs).toHaveLength(2)
    expect(scan.pairs[0].start).toBe(scan.pairs[0].end)
  })

  it('positionLabels 与 strip/clear 语义', () => {
    expect(positionLabels('GET §a§\nX: §§')).toEqual(['a', '∅'])
    expect(stripMarkers('a§b§c§')).toBe('abc§')
    expect(clearMarkers('a§b§c§')).toBe('abc')
  })
})

describe('addMarkAtSelection', () => {
  it('可在请求行方法/请求头名称等任意文字上加 §', () => {
    const text = 'GET http://example.com/\nUser-Agent: x\n\n'
    const nameStart = text.indexOf('User-Agent')
    const name = addMarkAtSelection(text, nameStart, nameStart + 'User-Agent'.length)
    expect(name.ok).toBe(true)
    if (name.ok) expect(name.text).toContain('§User-Agent§')
    const method = addMarkAtSelection(text, 0, 3)
    expect(method.ok).toBe(true)
    if (method.ok) expect(method.text.startsWith('§GET§')).toBe(true)
  })

  it('拒绝空选区、含 §、与已有 § 重叠', () => {
    const text = 'GET http://x/\nA: §b§\n\n'
    expect(addMarkAtSelection(text, 5, 5)).toEqual({ ok: false, reason: 'empty' })
    const open = text.indexOf('§')
    expect(addMarkAtSelection(text, open, open + 1)).toEqual({
      ok: false,
      reason: 'contains-marker'
    })
    expect(addMarkAtSelection(text, open + 1, text.lastIndexOf('§'))).toEqual({
      ok: false,
      reason: 'overlaps'
    })
  })

  it('相邻已有位置仍可插入', () => {
    const text = 'GET http://x/?a=§1§\n\n'
    const start = text.indexOf('a=')
    const result = addMarkAtSelection(text, start, start + 1)
    expect(result.ok).toBe(true)
  })
})

describe('autoMarkTemplate', () => {
  it('自动发现参数并保留手工编辑', () => {
    const text = 'GET http://example.com/?a=1\nX-Custom: keep\n\n'
    const result = autoMarkTemplate(text)
    expect(result.error).toBeUndefined()
    expect(result.added).toBe(1)
    expect(result.text).toContain('X-Custom: keep')
    expect(result.text).toContain('a=§1§')
  })

  it('跳过已有 § 且可重复执行', () => {
    const first = autoMarkTemplate('GET http://example.com/?a=1&b=2\n\n')
    expect(first.added).toBe(2)
    const second = autoMarkTemplate(first.text)
    expect(second.added).toBe(0)
    expect(second.text).toBe(first.text)
  })

  it('模板解析错误时不改动', () => {
    const text = 'GET /relative\n\n'
    const result = autoMarkTemplate(text)
    expect(result.added).toBe(0)
    expect(result.error).toBeTruthy()
    expect(result.text).toBe(text)
  })
})
