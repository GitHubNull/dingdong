import type {
  AdvancedSearchConfig,
  AdvancedSearchFields,
  FilterConfig,
  RequestSourceFilter,
  ScriptFilterConfig
} from './requestFilterTypes'

export type FilterConfigInput = Partial<Omit<FilterConfig, 'advancedSearch' | 'script'>> & {
  advancedSearch?: Partial<Omit<AdvancedSearchConfig, 'fields'>> & {
    fields?: Partial<AdvancedSearchFields>
  }
  script?: Partial<ScriptFilterConfig>
}

export function createDefaultFilterConfig(): FilterConfig {
  return {
    advancedMode: 'settings',
    search: '',
    method: '',
    host: '',
    statusCode: '',
    source: '',
    pluginName: '',
    contentType: '',
    timeRange: undefined,
    sizeRange: undefined,
    response: 'any',
    parameterized: 'any',
    urlParams: 'any',
    bodyParams: 'any',
    mimeSource: 'either',
    mimeTypes: [],
    customMime: '',
    statusExpression: '',
    extensionShow: [],
    extensionHide: [],
    noteCondition: 'any',
    noteSearch: '',
    colors: [],
    listenerPorts: '',
    inScopeOnly: false,
    advancedSearch: {
      term: '',
      regex: false,
      caseSensitive: false,
      wholeWord: false,
      negative: false,
      fields: {
        url: true,
        requestHeaders: false,
        responseHeaders: false,
        requestBody: false,
        responseBody: false,
        note: false
      }
    },
    script: { enabled: false, source: '' }
  }
}

export function normalizeFilterConfig(config: FilterConfigInput = {}): FilterConfig {
  const defaults = createDefaultFilterConfig()
  const { advancedSearch, script, ...rest } = config
  const legacySource = rest.source === ('websocket' as RequestSourceFilter) ? '' : rest.source
  return {
    ...defaults,
    ...rest,
    source: legacySource ?? defaults.source,
    pluginName: typeof rest.pluginName === 'string' ? rest.pluginName.trim() : defaults.pluginName,
    advancedMode: config.advancedMode ?? (script?.enabled ? 'script' : 'settings'),
    timeRange: config.timeRange ? { ...config.timeRange } : undefined,
    sizeRange: config.sizeRange ? { ...config.sizeRange } : undefined,
    mimeTypes: [...(config.mimeTypes ?? defaults.mimeTypes)],
    extensionShow: [...(config.extensionShow ?? defaults.extensionShow)],
    extensionHide: [...(config.extensionHide ?? defaults.extensionHide)],
    colors: [...(config.colors ?? defaults.colors)],
    advancedSearch: {
      ...defaults.advancedSearch,
      ...advancedSearch,
      fields: { ...defaults.advancedSearch.fields, ...advancedSearch?.fields }
    },
    script: { ...defaults.script, ...script }
  }
}

export function hasActiveAdvancedFilter(filters: FilterConfig): boolean {
  const search = filters.advancedSearch
  return search.negative || !!search.term.trim()
}

export function projectEffectiveFilterConfig(filters: FilterConfig): FilterConfig {
  const normalized = normalizeFilterConfig(filters)
  if (normalized.advancedMode === 'settings') {
    return normalizeFilterConfig({
      ...normalized,
      script: { ...normalized.script, enabled: false }
    })
  }
  const defaults = createDefaultFilterConfig()
  return normalizeFilterConfig({
    ...defaults,
    search: normalized.search,
    method: normalized.method,
    host: normalized.host,
    statusCode: normalized.statusCode,
    source: normalized.source,
    pluginName: normalized.pluginName,
    advancedMode: 'script',
    script: normalized.script
  })
}

export function hasRemoteFilter(filters: FilterConfig): boolean {
  if (filters.advancedMode === 'script') return filters.script.enabled
  return filters.inScopeOnly || hasActiveAdvancedFilter(filters)
}

export function remoteFilterSignature(filters: FilterConfig): string {
  const effective = projectEffectiveFilterConfig(filters)
  return JSON.stringify({
    advancedMode: effective.advancedMode,
    inScopeOnly: effective.inScopeOnly,
    advancedSearch: effective.advancedSearch,
    script: effective.script
  })
}
