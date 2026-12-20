import { describe, expect, it } from 'vitest'
import type { PipelineScript } from '@/services/api/pipelineTypes'
import { filterAndSortScripts, filterScripts, nextScriptOrder, sortScripts } from './scriptListUtils'

function makeScript(overrides: Partial<PipelineScript> & { id: string }): PipelineScript {
  return {
    name: '',
    source: 'func transform(in *NodeInput) (*NodeOutput, error) { return nil, nil }',
    files: [],
    description: '',
    enabled: true,
    order: 1,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides
  }
}

const scripts: PipelineScript[] = [
  makeScript({
    id: 'a',
    name: 'beta 签名脚本',
    description: '计算 sign',
    source: 'sha256',
    order: 2,
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z'
  }),
  makeScript({
    id: 'b',
    name: 'alpha xor 混淆',
    description: '',
    source: 'hex.DecodeString',
    order: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z'
  }),
  makeScript({
    id: 'c',
    name: 'gamma token 提取',
    description: '解析 X-Custom-Token',
    source: 'SetVars',
    order: 3,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z'
  })
]

describe('scriptListUtils', () => {
  it('nextScriptOrder 取现有最大序号 + 1', () => {
    expect(nextScriptOrder([])).toBe(1)
    expect(nextScriptOrder(scripts)).toBe(4)
    expect(nextScriptOrder([{ ...scripts[0], order: 0 }, { ...scripts[1], order: 7 }])).toBe(8)
  })

  it('filterScripts 按名称、描述、源码、ID 忽略大小写过滤', () => {
    expect(filterScripts(scripts, 'TOKEN').map((s) => s.id)).toEqual(['c'])
    expect(filterScripts(scripts, 'sign').map((s) => s.id)).toEqual(['a'])
    expect(filterScripts(scripts, 'hex.decode').map((s) => s.id)).toEqual(['b'])
    expect(filterScripts(scripts, '  ').length).toBe(3)
    expect(filterScripts(scripts, '无匹配')).toEqual([])
  })

  it('sortScripts 支持序号/名字/新增日期/最后更新日期升降序', () => {
    expect(sortScripts(scripts, 'order', 'asc').map((s) => s.id)).toEqual(['b', 'a', 'c'])
    expect(sortScripts(scripts, 'order', 'desc').map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(sortScripts(scripts, 'name', 'asc').map((s) => s.id)).toEqual(['b', 'a', 'c'])
    expect(sortScripts(scripts, 'name', 'desc').map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(sortScripts(scripts, 'createdAt', 'asc').map((s) => s.id)).toEqual(['b', 'c', 'a'])
    expect(sortScripts(scripts, 'createdAt', 'desc').map((s) => s.id)).toEqual(['a', 'c', 'b'])
    expect(sortScripts(scripts, 'updatedAt', 'asc').map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(sortScripts(scripts, 'updatedAt', 'desc').map((s) => s.id)).toEqual(['b', 'a', 'c'])
  })

  it('缺失日期的脚本无论升降序都排在最后', () => {
    const missing = [
      makeScript({ id: 'm1', name: 'm1', createdAt: '', updatedAt: '' }),
      ...scripts
    ]
    expect(sortScripts(missing, 'createdAt', 'asc').at(-1)?.id).toBe('m1')
    expect(sortScripts(missing, 'createdAt', 'desc').at(-1)?.id).toBe('m1')
    expect(sortScripts(missing, 'updatedAt', 'asc').at(-1)?.id).toBe('m1')
    expect(sortScripts(missing, 'updatedAt', 'desc').at(-1)?.id).toBe('m1')
  })

  it('filterAndSortScripts 组合过滤与排序', () => {
    expect(filterAndSortScripts(scripts, 'sign', 'order', 'desc').map((s) => s.id)).toEqual(['a'])
  })
})
