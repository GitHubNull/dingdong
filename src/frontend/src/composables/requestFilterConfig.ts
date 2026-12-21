import type {
  AdvancedFilterMode,
  AdvancedSearchConfig,
  AdvancedSearchFields,
  FilterConfig,
  MatchFilterConfig,
  ScriptFilterConfig
} from './requestFilterTypes'
import {
  activeMatchText,
  createDefaultMatchConfig,
  createEmptyMatchConfig
} from './matchConfigDefaults'

type StringListInput = string | string[]

export type FilterConfigInput = Partial<Omit<FilterConfig, 'advancedSearch' | 'script' | 'match' | 'method' | 'statusCode'>> & {
  method?: StringListInput
  statusCode?: StringListInput
  advancedSearch?: Partial<Omit<AdvancedSearchConfig, 'fields'>> & {
    fields?: Partial<AdvancedSearchFields>
  }
  script?: Partial<ScriptFilterConfig>
  match?: Partial<MatchFilterConfig>
}

const ADVANCED_MODES: AdvancedFilterMode[] = ['settings', 'match', 'script']

export function normalizeStringList(value: StringListInput | undefined): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  return [...new Set(raw.map(item => String(item ?? '').trim()).filter(Boolean))]
}

export function normalizeMatchConfig(config: Partial<MatchFilterConfig> | undefined): MatchFilterConfig {
  const defaults = createDefaultMatchConfig()
  const normalized: MatchFilterConfig = {
    enabled: config?.enabled === true,
    mode: config?.mode === 'yaml' ? 'yaml' : 'simple',
    simple: typeof config?.simple === 'string' ? config.simple : defaults.simple,
    yaml: typeof config?.yaml === 'string' ? config.yaml : defaults.yaml
  }
  if (typeof config?.ruleCount === 'number' && Number.isFinite(config.ruleCount) && config.ruleCount >= 0) {
    normalized.ruleCount = config.ruleCount
  }
  return normalized
}

export function createDefaultFilterConfig(): FilterConfig {
  return {
    advancedMode: 'settings',
    search: '',
    method: [],
    host: '',
    statusCode: [],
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
    match: createDefaultMatchConfig(),
    script: { enabled: false, source: '' }
  }
}

export function normalizeFilterConfig(config: FilterConfigInput = {}): FilterConfig {
  const defaults = createDefaultFilterConfig()
  const { advancedSearch, script, match, ...rest } = config
  const inferredMode: AdvancedFilterMode = script?.enabled
    ? 'script'
    : match?.enabled ? 'match' : 'settings'
  const mode = ADVANCED_MODES.includes(config.advancedMode as AdvancedFilterMode)
    ? config.advancedMode as AdvancedFilterMode
    : inferredMode
  return {
    ...defaults,
    ...rest,
    method: normalizeStringList(config.method),
    statusCode: normalizeStringList(config.statusCode),
    source: rest.source ?? defaults.source,
    pluginName: typeof rest.pluginName === 'string' ? rest.pluginName.trim() : defaults.pluginName,
    advancedMode: mode,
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
    match: normalizeMatchConfig(match),
    script: { ...defaults.script, ...script }
  }
}

export function hasActiveAdvancedFilter(filters: FilterConfig): boolean {
  const search = filters.advancedSearch
  return search.negative || !!search.term.trim()
}

export function projectEffectiveFilterConfig(filters: FilterConfig): FilterConfig {
  const normalized = normalizeFilterConfig(filters)
  const defaults = createDefaultFilterConfig()
  if (normalized.advancedMode === 'settings') {
    return normalizeFilterConfig({
      ...normalized,
      match: { ...createEmptyMatchConfig(), mode: normalized.match.mode },
      script: { ...normalized.script, enabled: false }
    })
  }
  const quick = {
    ...defaults,
    search: normalized.search,
    method: normalized.method,
    host: normalized.host,
    statusCode: normalized.statusCode,
    source: normalized.source,
    pluginName: normalized.pluginName,
    match: createEmptyMatchConfig(),
    script: { ...defaults.script, enabled: false }
  }
  if (normalized.advancedMode === 'match') {
    return normalizeFilterConfig({
      ...quick,
      advancedMode: 'match',
      match: normalized.match
    })
  }
  return normalizeFilterConfig({
    ...quick,
    advancedMode: 'script',
    script: normalized.script
  })
}

export function hasRemoteFilter(filters: FilterConfig): boolean {
  const normalized = normalizeFilterConfig(filters)
  if (normalized.advancedMode === 'script') return normalized.script.enabled
  if (normalized.advancedMode === 'match') return normalized.match.enabled
  return normalized.inScopeOnly || hasActiveAdvancedFilter(normalized)
}

export function remoteFilterSignature(filters: FilterConfig): string {
  const effective = projectEffectiveFilterConfig(filters)
  return JSON.stringify({
    advancedMode: effective.advancedMode,
    inScopeOnly: effective.inScopeOnly,
    advancedSearch: effective.advancedSearch,
    match: {
      enabled: effective.match.enabled,
      mode: effective.match.mode,
      text: activeMatchText(effective.match)
    },
    script: effective.script
  })
}
