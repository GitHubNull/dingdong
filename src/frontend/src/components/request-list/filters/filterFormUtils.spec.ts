import { describe, expect, it } from 'vitest'
import {
  createDefaultFilterConfig,
  hasActiveAdvancedFilter,
  hasRemoteFilter,
  normalizeFilterConfig,
  projectEffectiveFilterConfig,
  validateFilterConfig,
  type FilterConfigInput
} from './filterFormUtils'

function config(patch: FilterConfigInput = {}) {
  return normalizeFilterConfig(patch)
}

describe('createDefaultFilterConfig', () => {
  it('creates a fully inactive filter with independent nested values', () => {
    const first = createDefaultFilterConfig()
    const second = createDefaultFilterConfig()
    expect(first).toEqual(second)
    expect(hasRemoteFilter(first)).toBe(false)
    expect(first.advancedSearch.fields.url).toBe(true)

    expect(first.mimeTypes).not.toBe(second.mimeTypes)
    expect(first.extensionShow).not.toBe(second.extensionShow)
    expect(first.extensionHide).not.toBe(second.extensionHide)
    expect(first.colors).not.toBe(second.colors)
    expect(first.advancedSearch).not.toBe(second.advancedSearch)
    expect(first.advancedSearch.fields).not.toBe(second.advancedSearch.fields)
    expect(first.script).not.toBe(second.script)

    first.mimeTypes.push('html')
    first.extensionShow.push('js')
    first.extensionHide.push('(none)')
    first.colors.push('red')
    first.advancedSearch.fields.url = false
    first.script.source = 'changed'
    expect(second.mimeTypes).toEqual([])
    expect(second.extensionShow).toEqual([])
    expect(second.extensionHide).toEqual([])
    expect(second.colors).toEqual([])
    expect(second.advancedSearch.fields.url).toBe(true)
    expect(second.script.source).toBe('')
  })
})

describe('normalizeFilterConfig', () => {
  it('fills defaults and clones nested draft values', () => {
    const start = new Date('2026-01-01T00:00:00Z')
    const draft: FilterConfigInput = {
      search: 'token',
      mimeTypes: ['json', 'html'],
      extensionShow: ['.js'],
      extensionHide: ['(none)'],
      colors: ['red'],
      timeRange: { start },
      sizeRange: { min: 10, max: 20 },
      advancedSearch: { term: 'secret', fields: { note: true } },
      script: { enabled: true, source: 'return true' }
    }
    const normalized = normalizeFilterConfig(draft)
    expect(normalized.search).toBe('token')
    expect(normalized.method).toEqual([])
    expect(normalized.statusCode).toEqual([])
    expect(normalized.response).toBe('any')
    expect(normalized.advancedSearch.term).toBe('secret')
    expect(normalized.advancedSearch.fields).toEqual({
      url: true,
      requestHeaders: false,
      responseHeaders: false,
      requestBody: false,
      responseBody: false,
      note: true
    })
    expect(normalized.mimeTypes).not.toBe(draft.mimeTypes)
    expect(normalized.extensionShow).not.toBe(draft.extensionShow)
    expect(normalized.extensionHide).not.toBe(draft.extensionHide)
    expect(normalized.colors).not.toBe(draft.colors)
    expect(normalized.timeRange).not.toBe(draft.timeRange)
    expect(normalized.sizeRange).not.toBe(draft.sizeRange)
    expect(normalized.advancedSearch).not.toBe(draft.advancedSearch)
    expect(normalized.advancedSearch.fields).not.toBe(draft.advancedSearch?.fields)
    expect(normalized.script).not.toBe(draft.script)
    expect(normalized.advancedMode).toBe('script')
  })

  it('migrates legacy configs deterministically and keeps inactive drafts out of results', () => {
    expect(config().advancedMode).toBe('settings')
    expect(config({ script: { enabled: true, source: 'return true' } }).advancedMode).toBe('script')
    expect(config({ match: { enabled: true, mode: 'yaml' } }).advancedMode).toBe('match')
    const settings = config({
      advancedMode: 'settings', inScopeOnly: true,
      script: { enabled: true, source: 'return false' }
    })
    expect(hasRemoteFilter(settings)).toBe(true)
    expect(settings.advancedMode).toBe('settings')
  })

  it('normalizes legacy string method and status filters into trimmed unique arrays', () => {
    const normalized = normalizeFilterConfig({
      method: 'POST',
      statusCode: [' 200 ', '404', '200', '']
    })
    expect(normalized.method).toEqual(['POST'])
    expect(normalized.statusCode).toEqual(['200', '404'])
  })

  it('preserves valid match ruleCount and drops invalid values', () => {
    const kept = normalizeFilterConfig({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api', ruleCount: 2 }
    })
    expect(kept.match.ruleCount).toBe(2)
    const dropped = normalizeFilterConfig({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api', ruleCount: -1 }
    })
    expect('ruleCount' in dropped.match).toBe(false)
  })

  it('keeps only the active mode fields in the effective config', () => {
    const raw = normalizeFilterConfig({
      advancedMode: 'match',
      inScopeOnly: true,
      advancedSearch: { term: 'secret' },
      script: { enabled: true, source: 'return true' },
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api' }
    })
    const effective = projectEffectiveFilterConfig(raw)
    expect(effective.advancedMode).toBe('match')
    expect(effective.match.enabled).toBe(true)
    expect(effective.match.simple).toBe('GET,,/api')
    expect(effective.script).toEqual({ enabled: false, source: '' })
    expect(effective.inScopeOnly).toBe(false)
    expect(effective.advancedSearch.term).toBe('')

    const settings = projectEffectiveFilterConfig(normalizeFilterConfig({
      advancedMode: 'settings',
      match: { enabled: true, simple: 'GET,,/api' }
    }))
    expect(settings.match.enabled).toBe(false)
    expect(settings.match.simple).toBe('')
  })
})

describe('remote filter detection', () => {
  it('activates advanced search only for a term or negative search', () => {
    expect(hasActiveAdvancedFilter(config())).toBe(false)
    expect(hasActiveAdvancedFilter(config({
      advancedSearch: { fields: { responseBody: true } }
    }))).toBe(false)
    expect(hasActiveAdvancedFilter(config({
      advancedSearch: { term: ' token ' }
    }))).toBe(true)
    expect(hasActiveAdvancedFilter(config({
      advancedSearch: { negative: true }
    }))).toBe(true)
  })

  it('detects scope, script and advanced remote conditions', () => {
    expect(hasRemoteFilter(config({ inScopeOnly: true }))).toBe(true)
    expect(hasRemoteFilter(config({ script: { enabled: true } }))).toBe(true)
    expect(hasRemoteFilter(config({ match: { enabled: true } }))).toBe(true)
    expect(hasRemoteFilter(config({ advancedMode: 'match', match: { enabled: false } }))).toBe(false)
    expect(hasRemoteFilter(config({ advancedSearch: { term: 'x' } }))).toBe(true)
    expect(hasRemoteFilter(config({
      response: 'present',
      statusExpression: '200-299',
      listenerPorts: '8888'
    }))).toBe(false)
  })
})

describe('validateFilterConfig', () => {
  it('accepts valid status, listener, search and script expressions', () => {
    const result = validateFilterConfig(config({
      statusExpression: '100, 200-299,599',
      listenerPorts: '1,8000-9000, UNKNOWN',
      advancedSearch: { term: 'foo.*', regex: true },
      script: { enabled: true, source: 'return true' },
      mimeTypes: ['html', 'xml']
    }))
    expect(result).toEqual([])
  })

  it.each(['99', '600', '300-200', '200,,201', '20x'])(
    'rejects invalid status expression %s',
    statusExpression => {
      expect(validateFilterConfig(config({ statusExpression })).join(' ')).toContain('状态码')
    }
  )

  it.each(['0', '65536', '9000-8000', 'abc', '8888,'])(
    'rejects invalid listener expression %s',
    listenerPorts => {
      expect(validateFilterConfig(config({ listenerPorts })).join(' ')).toContain('监听端口')
    }
  )

  it('rejects an empty negative search and a search without fields', () => {
    expect(validateFilterConfig(config({
      advancedSearch: { negative: true }
    }))).toContain('排除搜索必须填写搜索内容')

    const noFields = config({
      advancedSearch: {
        term: 'token',
        fields: {
          url: false,
          requestHeaders: false,
          responseHeaders: false,
          requestBody: false,
          responseBody: false,
          note: false
        }
      }
    })
    expect(validateFilterConfig(noFields)).toContain('请至少选择一个搜索字段')
  })

  it('rejects malformed regex, empty scripts and unknown MIME categories', () => {
    expect(validateFilterConfig(config({
      advancedSearch: { term: '[', regex: true }
    }))).toContain('高级搜索正则表达式无效')
    expect(validateFilterConfig(config({
      script: { enabled: true, source: '  ' }
    }))).toContain('启用脚本过滤时必须填写脚本源码')
    expect(validateFilterConfig(config({ mimeTypes: ['json'] })).join(' ')).toContain('MIME')
  })

  it('validates only the active mode', () => {
    expect(validateFilterConfig(config({
      advancedMode: 'settings',
      advancedSearch: { term: '[', regex: true },
      script: { enabled: true, source: '' }
    }))).toEqual(['高级搜索正则表达式无效'])
    expect(validateFilterConfig(config({
      advancedMode: 'script',
      statusExpression: 'invalid',
      advancedSearch: { term: '[', regex: true },
      script: { enabled: true, source: 'return true' }
    }))).toEqual([])
  })
})
