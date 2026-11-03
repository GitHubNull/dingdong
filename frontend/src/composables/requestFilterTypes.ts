import type { RequestItem } from '../services/api'

export type ResponseFilter = 'any' | 'present' | 'missing'
export type TriStateFilter = 'any' | 'yes' | 'no'
export type MimeSource = 'either' | 'request' | 'response'
export type AdvancedFilterMode = 'settings' | 'script'
export type RequestSourceFilter = '' | 'proxy' | 'replay' | 'plugin'

export interface AdvancedSearchFields {
  url: boolean
  requestHeaders: boolean
  responseHeaders: boolean
  requestBody: boolean
  responseBody: boolean
  note: boolean
}

export interface AdvancedSearchConfig {
  term: string
  regex: boolean
  caseSensitive: boolean
  wholeWord: boolean
  negative: boolean
  fields: AdvancedSearchFields
}

export interface ScriptFilterConfig {
  enabled: boolean
  source: string
}

export interface FilterConfig {
  advancedMode: AdvancedFilterMode
  /** 搜索关键字 */
  search: string
  /** HTTP方法过滤 */
  method: string
  /** 主机名过滤 */
  host: string
  /** 状态码过滤 */
  statusCode: string
  /** 来源过滤（代理 / 重放 / 插件） */
  source: RequestSourceFilter
  /** 来源为 plugin 时的插件名称精确匹配（留空匹配全部插件流量） */
  pluginName: string
  /** 时间范围过滤 */
  timeRange?: {
    start?: Date
    end?: Date
  }
  /** 大小范围过滤 */
  sizeRange?: {
    min?: number
    max?: number
  }
  /** 内容类型过滤 */
  contentType: string
  response: ResponseFilter
  parameterized: TriStateFilter
  urlParams: TriStateFilter
  bodyParams: TriStateFilter
  mimeSource: MimeSource
  mimeTypes: string[]
  customMime: string
  statusExpression: string
  extensionShow: string[]
  extensionHide: string[]
  noteCondition: 'any' | 'with' | 'without'
  noteSearch: string
  colors: string[]
  listenerPorts: string
  inScopeOnly: boolean
  advancedSearch: AdvancedSearchConfig
  script: ScriptFilterConfig
}

export interface SortConfig {
  /** 排序字段 */
  column: string
  /** 排序方向 */
  direction: 'asc' | 'desc'
}

export interface UseRequestFilteringOptions {
  initialFilters?: Partial<FilterConfig>
  initialSort?: SortConfig
  onFilterChange?: (filters: FilterConfig, filteredCount: number) => void
  onSortChange?: (sort: SortConfig) => void
  getItemRevision?: (item: RequestItem) => string | number
}
