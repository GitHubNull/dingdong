import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '@/i18n'
import { MATCH_TEMPLATE_DEFAULTS } from './matchTemplates'
import {
  countMatchRules,
  createDefaultMatchConfig,
  getDefaultMatchSimpleTemplate,
  getDefaultMatchYamlTemplate,
  localizeDefaultMatchTemplates
} from './matchConfigDefaults'

const CJK = /[\u3400-\u9fff]/

afterEach(() => {
  setLocale('zh-CN')
})

describe('match template defaults', () => {
  it('provides Chinese templates by default and English templates in en-US', () => {
    expect(getDefaultMatchSimpleTemplate()).toBe(MATCH_TEMPLATE_DEFAULTS['zh-CN'].simple)
    expect(getDefaultMatchSimpleTemplate()).toContain('匹配规则')
    expect(getDefaultMatchYamlTemplate()).toContain('匹配配置')

    setLocale('en-US')
    const simple = getDefaultMatchSimpleTemplate()
    const yaml = getDefaultMatchYamlTemplate()
    expect(simple).not.toBe(MATCH_TEMPLATE_DEFAULTS['zh-CN'].simple)
    expect(simple).not.toMatch(CJK)
    expect(yaml).not.toMatch(CJK)
    expect(simple).toContain('One match rule per line')

    const config = createDefaultMatchConfig()
    expect(config.simple).toBe(simple)
    expect(config.yaml).toBe(yaml)
  })

  it('localizes untouched default templates after runtime locale switch while preserving edits', () => {
    const zh = createDefaultMatchConfig()
    setLocale('en-US')
    const localized = localizeDefaultMatchTemplates(zh)
    expect(localized.simple).toBe(MATCH_TEMPLATE_DEFAULTS['en-US'].simple)
    expect(localized.yaml).toBe(MATCH_TEMPLATE_DEFAULTS['en-US'].yaml)

    const edited = localizeDefaultMatchTemplates({ ...zh, simple: 'GET,,/api' })
    expect(edited.simple).toBe('GET,,/api')
    expect(edited.yaml).toBe(MATCH_TEMPLATE_DEFAULTS['en-US'].yaml)

    const en = createDefaultMatchConfig()
    setLocale('zh-CN')
    expect(localizeDefaultMatchTemplates(en).simple).toBe(MATCH_TEMPLATE_DEFAULTS['zh-CN'].simple)
    expect(localizeDefaultMatchTemplates(en).yaml).toBe(MATCH_TEMPLATE_DEFAULTS['zh-CN'].yaml)
  })
})

describe('countMatchRules', () => {
  it('deduplicates simple rules, prefers ruleCount and counts yaml items', () => {
    const base = {
      enabled: true,
      mode: 'simple' as const,
      simple: [
        '*, *, *, path, keyword, /a',
        '*, *, *, path, keyword, /a',
        '# comment',
        ''
      ].join('\n'),
      yaml: ''
    }
    expect(countMatchRules(base)).toBe(1)
    expect(countMatchRules({ ...base, ruleCount: 5 })).toBe(5)
    expect(countMatchRules({ ...base, ruleCount: -1 })).toBe(1)

    const yaml = {
      enabled: true,
      mode: 'yaml' as const,
      simple: '',
      yaml: 'rules:\n  - location: path\n  - location: body\n#   - ignored'
    }
    expect(countMatchRules(yaml)).toBe(2)
  })
})
