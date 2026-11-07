import { describe, expect, it } from 'vitest'
import {
  cloneScopeConfig,
  cloneScopeRule,
  createEmptyScopeConfig,
  createScopeRule,
  parsePastedUrls,
  validateScopeConfig
} from './scopeRules'

describe('createScopeRule', () => {
  it('creates an enabled simple rule with isolated default values', () => {
    expect(createScopeRule('https://example.com/', 'rule-1')).toEqual({
      id: 'rule-1',
      enabled: true,
      prefix: 'https://example.com/',
      includeSubdomains: false,
      protocol: '',
      hostOrIpRange: '',
      port: '',
      file: ''
    })
  })
})

describe('parsePastedUrls', () => {
  it('creates one enabled rule per non-empty URL line', () => {
    let sequence = 0
    const result = parsePastedUrls(
      ' https://example.com \r\n\nhttp://localhost:8080/api\n',
      () => `rule-${++sequence}`
    )

    expect(result.errors).toEqual([])
    expect(result.rules.map(rule => rule.prefix)).toEqual([
      'https://example.com/',
      'http://localhost:8080/api'
    ])
    expect(result.rules.map(rule => rule.id)).toEqual(['rule-1', 'rule-2'])
    expect(result.rules.every(rule => rule.enabled)).toBe(true)
  })

  it('reports invalid lines without hiding valid parsed rules', () => {
    const result = parsePastedUrls(
      'https://valid.example\nnot-a-url\nftp://wrong.example',
      () => 'generated-id'
    )

    expect(result.rules).toHaveLength(1)
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0]).toContain('第 2 行')
    expect(result.errors[1]).toContain('第 3 行')
  })

  it('ignores an empty clipboard', () => {
    expect(parsePastedUrls(' \n\r\n')).toEqual({ rules: [], errors: [] })
  })
})

describe('scope config cloning', () => {
  it('deep clones every rule and both rule arrays', () => {
    const original = createEmptyScopeConfig()
    original.includes.push(createScopeRule('https://include.example/', 'include'))
    original.excludes.push(createScopeRule('https://exclude.example/', 'exclude'))

    const cloned = cloneScopeConfig(original)
    expect(cloned).toEqual(original)
    expect(cloned).not.toBe(original)
    expect(cloned.includes).not.toBe(original.includes)
    expect(cloned.excludes).not.toBe(original.excludes)
    expect(cloned.includes[0]).not.toBe(original.includes[0])
    expect(cloned.excludes[0]).not.toBe(original.excludes[0])

    cloned.includes[0].prefix = 'https://changed.example/'
    cloned.excludes[0].enabled = false
    cloned.advancedControl = true
    expect(original.includes[0].prefix).toBe('https://include.example/')
    expect(original.excludes[0].enabled).toBe(true)
    expect(original.advancedControl).toBe(false)
  })

  it('clones rule fields without retaining object references', () => {
    const original = createScopeRule('https://example.com/', 'same-id')
    const cloned = cloneScopeRule(original)
    cloned.hostOrIpRange = '192.168.1.0/24'
    expect(cloned).not.toBe(original)
    expect(original.hostOrIpRange).toBe('')
  })
})

describe('validateScopeConfig', () => {
  it('validates enabled simple prefixes and skips disabled rules', () => {
    const config = createEmptyScopeConfig()
    config.includes.push(createScopeRule('', 'invalid'))
    expect(validateScopeConfig(config)).toContain('Prefix 不能为空')

    config.includes[0].enabled = false
    expect(validateScopeConfig(config)).toBeNull()
  })
})
