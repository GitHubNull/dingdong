export interface FilterConfig {
/** 搜索关键字 */
search: string
/** HTTP方法过滤 */
method: string
/** 主机名过滤 */
host: string
/** 状态码过滤 */
statusCode: string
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
}
