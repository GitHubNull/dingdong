import { describe, expect, it } from 'vitest'

import type { PayloadSetConfig } from '@/services/api'
import { variantCount } from '@/services/api'

import { applyProcessing, applyUrlEncoding, dedupeStrings, estimateSetSize, previewSet } from './payloadGenerators'

// 与 src/backend/src/intruder/payload.rs、variants.rs 单测保持同表的 parity 期望。
function set(kind: PayloadSetConfig['kind'], config: Record<string, unknown>): PayloadSetConfig {
  return { kind, config, processing: [] }
}

describe('estimateSetSize parity（对齐 Rust expand_set 条数）', () => {
  it('numbers 正序/逆序/hex', () => {
    expect(estimateSetSize(set('numbers', { from: 1, to: 4, step: 1 }))).toBe(4)
    expect(estimateSetSize(set('numbers', { from: 3, to: 1, step: -1 }))).toBe(3)
    expect(estimateSetSize(set('numbers', { from: 255, to: 255, step: 1, format: 'hex' }))).toBe(1)
    expect(estimateSetSize(set('numbers', { from: 1, to: 4, step: -1 }))).toBe(0)
  })

  it('dates 按步进计数', () => {
    const config = {
      from: '2026-01-01',
      to: '2026-01-03',
      stepAmount: 1,
      stepUnit: 'days',
      format: '%Y%m%d'
    }
    expect(estimateSetSize(set('dates', config))).toBe(3)
    expect(previewSet(set('dates', config)).items).toEqual(['20260101', '20260102', '20260103'])
  })

  it('bruteForcer 组合数', () => {
    const config = { charset: 'ab', minLength: 1, maxLength: 2 }
    expect(estimateSetSize(set('bruteForcer', config))).toBe(6)
    expect(previewSet(set('bruteForcer', config)).items).toEqual(['a', 'b', 'aa', 'ab', 'ba', 'bb'])
  })

  it('nullPayloads 与列表类', () => {
    expect(estimateSetSize(set('nullPayloads', { count: 3 }))).toBe(3)
    expect(estimateSetSize(set('simpleList', { items: ['a', 'b'] }))).toBe(2)
    expect(estimateSetSize(set('caseModification', { items: ['x'], mode: 'upper' }))).toBe(1)
    expect(estimateSetSize(set('characterSubstitution', { items: ['x'], pairs: [['a', 'b']] }))).toBe(1)
  })
})

describe('caseModification / characterSubstitution parity（对齐 Rust expand_kind）', () => {
  it('caseModification 四种模式', () => {
    expect(previewSet(set('caseModification', { items: ['Admin User'], mode: 'lower' })).items).toEqual([
      'admin user'
    ])
    expect(previewSet(set('caseModification', { items: ['Admin User'], mode: 'upper' })).items).toEqual([
      'ADMIN USER'
    ])
    expect(
      previewSet(set('caseModification', { items: ['admin user', 'foo_bar'], mode: 'properName' })).items
    ).toEqual(['Admin User', 'Foo_Bar'])
    expect(previewSet(set('caseModification', { items: ['abcd'], mode: 'alternateCase' })).items).toEqual([
      'aBcD'
    ])
  })

  it('characterSubstitution 按顺序替换', () => {
    expect(
      previewSet(
        set('characterSubstitution', { items: ['password'], pairs: [['a', '4'], ['o', '0']] })
      ).items
    ).toEqual(['p4ssw0rd'])
    expect(
      previewSet(
        set('characterSubstitution', { items: ['aaa'], pairs: [['aa', 'b'], ['b', 'c']] })
      ).items
    ).toEqual(['ca'])
  })
})

describe('applyProcessing parity（对齐 Rust apply_processing）', () => {
  it('规则链顺序执行', () => {
    const result = applyProcessing(
      'a b',
      [
        { type: 'prefix', args: ['pre-'] },
        { type: 'suffix', args: ['-post'] },
        { type: 'urlencode', args: [] },
        { type: 'base64encode', args: [] },
        { type: 'base64decode', args: [] },
        { type: 'replace', args: ['pre-', 'x'] }
      ]
    )
    expect(result).toBe('xa%20b-post')
  })

  it('disabled 规则跳过（对齐 Rust 的 enabled=false 跳过）', () => {
    expect(
      applyProcessing('ab', [
        { type: 'prefix', args: ['x'] },
        { type: 'suffix', args: ['y'], enabled: false }
      ])
    ).toBe('xab')
    expect(applyProcessing('ab', [{ type: 'prefix', args: ['x'], enabled: false }])).toBe('ab')
  })
})

describe('applyUrlEncoding parity（对齐 Rust percent_encode_chars，processing 后应用）', () => {
  it('仅编码字符集中的字符，大小写 HEX', () => {
    expect(applyUrlEncoding('a=b&c', '= &')).toBe('a%3Db%26c')
    expect(applyUrlEncoding('a=b', '')).toBe('a=b')
    expect(applyUrlEncoding('a=b', undefined)).toBe('a=b')
  })

  it('多字节字符按 UTF-8 逐字节编码', () => {
    expect(applyUrlEncoding('中', '中')).toBe('%E4%B8%AD')
  })

  it('不在字符集中的 % 与字母保持原样', () => {
    expect(applyUrlEncoding('100% sure', '%')).toBe('100%25 sure')
  })
})

describe('dedupeStrings parity（对齐 Burp Simple list Dedup）', () => {
  it('去重并保持首次出现顺序', () => {
    expect(dedupeStrings(['a', 'b', 'a', 'c', 'b'])).toEqual(['a', 'b', 'c'])
    expect(dedupeStrings([])).toEqual([])
  })
})

describe('variantCount parity（对齐 Rust variant_count）', () => {
  it('四种攻击类型计数', () => {
    expect(variantCount('sniper', 3, [4])).toBe(12)
    expect(variantCount('batteringRam', 2, [5])).toBe(5)
    expect(variantCount('pitchfork', 3, [4, 2, 3])).toBe(2)
    expect(variantCount('clusterBomb', 3, [2, 3, 4])).toBe(24)
    expect(variantCount('sniper', 2, [])).toBe(0)
    expect(variantCount('clusterBomb', 2, [2, 0])).toBe(0)
  })
})
