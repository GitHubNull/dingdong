import { describe, expect, it } from 'vitest'

import type { ScopeRule } from '@/services/api'
import { mergeScopeRules, scopeSectionYaml } from './scopeSectionYaml'

function rule(prefix: string, extra: Partial<ScopeRule> = {}): ScopeRule {
  return {
    id: `id-${prefix}`,
    enabled: true,
    prefix,
    includeSubdomains: true,
    protocol: '',
    hostOrIpRange: '',
    port: '',
    file: '',
    ...extra
  }
}

describe('scopeSectionYaml', () => {
  it('输出固定 schema 并转义字符串', () => {
    const text = scopeSectionYaml('includes', [
      rule('https://a.example.com', { port: '8443' }),
      rule('it\'s: #z')
    ])
    expect(text).toContain("version: '1.0'")
    expect(text).toContain('kind: includes')
    expect(text).toContain('  - enabled: true')
    expect(text).toContain('    prefix: "https://a.example.com"')
    expect(text).toContain('    port: "8443"')
    expect(text).toContain('    prefix: "it\'s: #z"')
  })

  it('空列表也输出合法骨架', () => {
    const text = scopeSectionYaml('excludes', [])
    expect(text).toContain('kind: excludes')
    expect(text.trim().endsWith('rules:')).toBe(true)
  })
})

describe('mergeScopeRules', () => {
  it('按 prefix.trim() 去重并计数', () => {
    const existing = [rule('https://a.example.com')]
    const imported = [
      rule(' https://a.example.com '),
      rule('https://b.example.com'),
      rule('https://b.example.com')
    ]
    const result = mergeScopeRules(existing, imported)
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(2)
    expect(result.rules.map((r) => r.prefix)).toEqual([
      'https://a.example.com',
      'https://b.example.com'
    ])
    expect(result.rules[0]).toBe(existing[0])
  })

  it('大小写不折叠', () => {
    const result = mergeScopeRules([rule('A.example.com')], [rule('a.example.com')])
    expect(result.added).toBe(1)
    expect(result.skipped).toBe(0)
  })

  it('空前缀导入计为跳过', () => {
    const result = mergeScopeRules([], [rule('   ')])
    expect(result.added).toBe(0)
    expect(result.skipped).toBe(1)
  })
})
