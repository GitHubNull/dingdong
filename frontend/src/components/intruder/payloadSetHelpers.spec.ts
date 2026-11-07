import { describe, expect, it } from 'vitest'

import type { PayloadSetConfig } from '@/services/api'

import {
  appendPayloadItem,
  appendPayloadPair,
  clampActiveIndex,
  defaultPayloadConfig,
  normalizePayloadItem,
  payloadItems,
  payloadPairs,
  payloadSetOptions,
  removePayloadItem,
  removePayloadPair,
  replacePayloadItem,
  replacePayloadPair,
  setPositionText
} from './payloadSetHelpers'

function set(kind: PayloadSetConfig['kind'], config: Record<string, unknown>): PayloadSetConfig {
  return { kind, config, processing: [] }
}

describe('payloadSetHelpers', () => {
  it('每种类型都有可用的默认配置', () => {
    expect(defaultPayloadConfig('simpleList')).toEqual({ items: ['test'] })
    expect(defaultPayloadConfig('numbers')).toMatchObject({ from: 0, to: 100, step: 1 })
    expect(defaultPayloadConfig('characterSubstitution')).toMatchObject({ items: ['password'] })
    for (const kind of [
      'simpleList',
      'numbers',
      'dates',
      'bruteForcer',
      'nullPayloads',
      'caseModification',
      'characterSubstitution'
    ] as const) {
      expect(Object.keys(defaultPayloadConfig(kind)).length).toBeGreaterThan(0)
    }
  })

  it('activeIndex 随 setCount 收缩而收敛', () => {
    expect(clampActiveIndex(3, 2)).toBe(1)
    expect(clampActiveIndex(-1, 2)).toBe(0)
    expect(clampActiveIndex(0, 0)).toBe(0)
  })

  it('位置文案区分单体与多集', () => {
    expect(setPositionText(0, 'sniper', ['a', 'b'])).toBe('全部 2 个 §位置（a、b）')
    expect(setPositionText(1, 'pitchfork', ['user', 'pass'])).toBe('§pass§')
    expect(setPositionText(0, 'clusterBomb', [])).toBe('无对应 §位置')
  })

  it('下拉选项带集号、位置与条数', () => {
    const sets = [set('simpleList', { items: ['a', 'b'] }), set('numbers', { from: 1, to: 3, step: 1 })]
    const options = payloadSetOptions(sets, 'pitchfork', ['user', 'pass'])
    expect(options[0].label).toBe('集 1 · §user§ · 2 条')
    expect(options[1].label).toBe('集 2 · §pass§ · 3 条')
  })

  it('条目增删改保持不可变', () => {
    const items = ['a', 'b', 'c']
    expect(appendPayloadItem(items, ' d ')).toEqual(['a', 'b', 'c', 'd'])
    expect(appendPayloadItem(items, '   ')).toBe(items)
    expect(replacePayloadItem(items, 1, ' B ')).toEqual(['a', 'B', 'c'])
    expect(replacePayloadItem(items, 9, 'x')).toBe(items)
    expect(removePayloadItem(items, 1)).toEqual(['a', 'c'])
    expect(items).toEqual(['a', 'b', 'c'])
    expect(normalizePayloadItem('  x  ')).toBe('x')
  })

  it('读取 items/pairs 并过滤畸形数据', () => {
    expect(payloadItems({ items: ['a', 1, 'b'] })).toEqual(['a', 'b'])
    expect(payloadItems({})).toEqual([])
    expect(payloadPairs({ pairs: [['a', 'b'], ['x'], 'y'] })).toEqual([['a', 'b']])
    expect(payloadPairs({})).toEqual([])
  })

  it('替换对增删改拒绝空原字符', () => {
    const pairs: Array<[string, string]> = [['a', '4']]
    expect(appendPayloadPair(pairs, ['', 'x'])).toBe(pairs)
    expect(appendPayloadPair(pairs, ['e', '3'])).toEqual([
      ['a', '4'],
      ['e', '3']
    ])
    expect(replacePayloadPair(pairs, 0, ['a', '@'])).toEqual([['a', '@']])
    expect(removePayloadPair(pairs, 0)).toEqual([])
  })
})
