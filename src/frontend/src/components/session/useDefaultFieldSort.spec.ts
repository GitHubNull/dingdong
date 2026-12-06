import { describe, expect, it } from 'vitest'

import type { SessionDefaultField } from '@/services/api/sessionTypes'
import {
  cycleDefaultFieldSort,
  DEFAULT_FIELD_SORT,
  sortDefaultFields
} from './useDefaultFieldSort'

function field(name: string, expression = `${name}-expr`, builtin = false): SessionDefaultField {
  return { id: `id-${name}`, name, location: 'header', expression, builtin, sortOrder: 0 }
}

const label = (item: SessionDefaultField): string => `位置-${item.location}`

describe('cycleDefaultFieldSort', () => {
  it('新列进入升序', () => {
    expect(cycleDefaultFieldSort({ key: null, dir: 'asc' }, 'name')).toEqual({
      key: 'name',
      dir: 'asc'
    })
    expect(cycleDefaultFieldSort({ key: 'expression', dir: 'desc' }, 'name')).toEqual({
      key: 'name',
      dir: 'asc'
    })
  })

  it('同列升序→降序→恢复原始顺序', () => {
    expect(cycleDefaultFieldSort({ key: 'name', dir: 'asc' }, 'name')).toEqual({
      key: 'name',
      dir: 'desc'
    })
    expect(cycleDefaultFieldSort({ key: 'name', dir: 'desc' }, 'name')).toEqual(DEFAULT_FIELD_SORT)
  })
})

describe('sortDefaultFields', () => {
  const fields = [field('beta'), field('Alpha'), field('gamma')]

  it('未设排序列时保持原始顺序且返回同一引用', () => {
    expect(sortDefaultFields(fields, DEFAULT_FIELD_SORT, label)).toBe(fields)
  })

  it('按名称升序/降序', () => {
    expect(sortDefaultFields(fields, { key: 'name', dir: 'asc' }, label).map((f) => f.name)).toEqual(
      ['Alpha', 'beta', 'gamma']
    )
    expect(sortDefaultFields(fields, { key: 'name', dir: 'desc' }, label).map((f) => f.name)).toEqual(
      ['gamma', 'beta', 'Alpha']
    )
  })

  it('按位置文案排序且不改变原数组', () => {
    const mixed = [
      { ...field('a'), location: 'header' as const },
      { ...field('b'), location: 'bodyJson' as const }
    ]
    const labelOf = (item: SessionDefaultField): string =>
      item.location === 'header' ? 'A-Header' : 'B-JSON'
    const sorted = sortDefaultFields(mixed, { key: 'position', dir: 'desc' }, labelOf)
    expect(sorted.map((f) => f.name)).toEqual(['b', 'a'])
    expect(mixed.map((f) => f.name)).toEqual(['a', 'b'])
  })

  it('按来源排序：内置在前', () => {
    const mixed = [field('custom', 'e', false), field('builtin', 'e', true)]
    const sorted = sortDefaultFields(mixed, { key: 'source', dir: 'asc' }, label)
    expect(sorted.map((f) => f.builtin)).toEqual([true, false])
  })
})
