import { describe, expect, it } from 'vitest'
import { normalizeFilterConfig } from './filterFormUtils'
import { clearActiveFilter, getActiveFilterChips } from './ActiveFilterChips.vue'

describe('ActiveFilterChips summaries', () => {
  it('is empty for defaults and ignores inactive advanced options', () => {
    const filters = normalizeFilterConfig({
      advancedSearch: { regex: true, caseSensitive: true, fields: { responseBody: true } },
      script: { enabled: false, source: 'func matches(item *HistoryItem) bool { return true }' }
    })
    expect(getActiveFilterChips(filters)).toEqual([])
  })

  it('summarizes every active metadata, search, scope and script condition', () => {
    const filters = normalizeFilterConfig({
      search: 'api', method: ['POST'], host: 'example.test', statusCode: ['200-299'], contentType: 'json',
      timeRange: { start: new Date(2026, 0, 1), end: new Date(2026, 0, 2) },
      sizeRange: { min: 10, max: 200 }, response: 'present', parameterized: 'yes', urlParams: 'no',
      bodyParams: 'yes', mimeSource: 'response', mimeTypes: ['xml'], customMime: 'json',
      statusExpression: '200,404', extensionShow: ['js'], extensionHide: ['png'],
      noteCondition: 'with', noteSearch: 'token', colors: ['red'], listenerPorts: '8888', inScopeOnly: true,
      advancedSearch: { term: 'secret', regex: true, negative: true, fields: { responseBody: true } },
      script: { enabled: true, source: 'return true' },
      advancedMode: 'settings'
    })
    const chips = getActiveFilterChips(filters)
    expect(chips.map(chip => chip.key)).toEqual([
      'search', 'method', 'host', 'statusCode', 'contentType', 'timeRange', 'sizeRange', 'response',
      'parameterized', 'urlParams', 'bodyParams', 'mimeTypes', 'customMime', 'mimeSource',
      'statusExpression', 'extensionShow', 'extensionHide', 'noteCondition', 'noteSearch', 'colors',
      'listenerPorts', 'inScopeOnly', 'advancedSearch'
    ])
    expect(chips.find(chip => chip.key === 'advancedSearch')?.label).toContain('排除')
    expect(chips.find(chip => chip.key === 'advancedSearch')?.label).toContain('响应正文')
    expect(chips.find(chip => chip.key === 'inScopeOnly')?.label).toContain('目标域')
  })

  it('shows only quick conditions and Go in script mode', () => {
    const filters = normalizeFilterConfig({
      advancedMode: 'script', search: 'api', response: 'missing', inScopeOnly: true,
      advancedSearch: { term: 'secret' }, script: { enabled: true, source: 'return true' }
    })
    expect(getActiveFilterChips(filters).map(chip => chip.key)).toEqual(['search', 'script'])
  })

  it('summarizes source with friendly labels and plugin name', () => {
    expect(getActiveFilterChips(normalizeFilterConfig({ source: 'replay' }))[0]?.label).toBe('来源：重放')
    expect(getActiveFilterChips(normalizeFilterConfig({ source: 'proxy' }))[0]?.label).toBe('来源：代理（含 WebSocket 握手）')
    const plugin = normalizeFilterConfig({ source: 'plugin', pluginName: 'scanner' })
    expect(getActiveFilterChips(plugin)[0]?.label).toBe('来源：插件（scanner）')
    const anyPlugin = normalizeFilterConfig({ source: 'plugin' })
    expect(getActiveFilterChips(anyPlugin)[0]?.label).toBe('来源：插件')
  })

  it('deduplicates identical simple match rules and prefers backend ruleCount', () => {
    const duplicate = normalizeFilterConfig({
      advancedMode: 'match',
      match: {
        enabled: true,
        mode: 'simple',
        simple: '*, *, *, path, keyword, /api/login\n*, *, *, path, keyword, /api/login'
      }
    })
    const dedupChip = getActiveFilterChips(duplicate).find(chip => chip.key === 'match')
    expect(dedupChip?.label).toContain('简洁模式（1 条规则）')

    const validated = normalizeFilterConfig({
      ...duplicate,
      match: { ...duplicate.match, ruleCount: 1 }
    })
    expect(validated.match.ruleCount).toBe(1)
    expect(getActiveFilterChips(validated).find(chip => chip.key === 'match')?.label)
      .toContain('简洁模式（1 条规则）')
  })

  it('clears each summarized condition without mutating the active configuration', () => {
    const filters = normalizeFilterConfig({
      search: 'api', mimeTypes: ['xml'], customMime: 'json', mimeSource: 'request',
      advancedSearch: { term: 'token', fields: { requestBody: true } },
      script: { enabled: true, source: 'source' }, inScopeOnly: true
    })
    const originalScript = filters.script
    for (const chip of getActiveFilterChips(filters)) {
      const cleared = clearActiveFilter(filters, chip.key)
      expect(getActiveFilterChips(cleared).some(item => item.key === chip.key)).toBe(false)
      expect(cleared).not.toBe(filters)
    }
    expect(filters.search).toBe('api')
    expect(filters.script).toBe(originalScript)
    expect(filters.script.source).toBe('source')
    expect(filters.inScopeOnly).toBe(true)
  })

  it('deep-clones nested values when clearing a condition', () => {
    const filters = normalizeFilterConfig({
      advancedSearch: { term: 'token', fields: { note: true } },
      timeRange: { start: new Date(2026, 0, 1) }
    })
    const cleared = clearActiveFilter(filters, 'advancedSearch')
    expect(cleared.advancedSearch.term).toBe('')
    expect(cleared.advancedSearch.fields).not.toBe(filters.advancedSearch.fields)
    expect(cleared.timeRange).not.toBe(filters.timeRange)
    expect(filters.advancedSearch.term).toBe('token')
  })
})
