import { computed, ref, watch, type Component, type Ref } from 'vue'
import { DdArrowDown, DdArrowUp, DdSort } from '@/components/ui/icon/ddCompatIcons'
import type { RequestItem } from '@/services/api'
import { getFieldValueForSort, getFullUrl } from './originalRequestFormatters'

export type SortDirection = 'asc' | 'desc'

export interface SortState {
  field: string
  order: SortDirection | null
}

export const ORIGINAL_REQUEST_SORT_STORAGE_KEY = 'repeater.original.sort'

const NUMERIC_COLUMNS = new Set([
  'dataSequence', 'statusCode', 'responseTime', 'requestSize', 'responseSize'
])

export interface OriginalRequestSortOptions {
  storageKey?: string
  /** 当前可排序且可见的列；留空表示不限制（仅校验字段非空） */
  sortableColumns?: Ref<string[]>
  /** 稳定显示序号（按加入顺序编号，不随筛选/其他列排序变化）；留空按当前列表位置编号 */
  getDisplayIndex?: (request: RequestItem) => number
}

function readSortState(key: string): SortState | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { field?: unknown; order?: unknown }
    if (typeof parsed?.field !== 'string' || !parsed.field) return null
    if (parsed.order !== 'asc' && parsed.order !== 'desc') return null
    return { field: parsed.field, order: parsed.order }
  } catch {
    return null
  }
}

function sortKeyOf(request: RequestItem, column: string): number | string {
  if (column === 'timestamp') {
    const value = new Date(request.timestamp as unknown as string).getTime()
    return Number.isNaN(value) ? 0 : value
  }
  if (column === 'url') return getFullUrl(request)
  if (NUMERIC_COLUMNS.has(column)) return Number(getFieldValueForSort(request, column)) || 0
  const value = getFieldValueForSort(request, column)
  return value === undefined || value === null ? '' : String(value)
}

/** 重放目标列表排序：表头点击三态（升 → 降 → 取消）+ 类型化比较 + localStorage 持久化。 */
export function useOriginalRequestSorting(
  requests: Ref<RequestItem[]>,
  options: OriginalRequestSortOptions = {}
) {
  const storageKey = options.storageKey ?? ORIGINAL_REQUEST_SORT_STORAGE_KEY
  const sortState = ref<SortState>({ field: '', order: null })

  const isAllowedField = (field: string): boolean => (
    options.sortableColumns ? options.sortableColumns.value.includes(field) : Boolean(field)
  )

  const persist = () => {
    try {
      if (!sortState.value.field || !sortState.value.order) {
        localStorage.removeItem(storageKey)
      } else {
        localStorage.setItem(storageKey, JSON.stringify(sortState.value))
      }
    } catch {
      // 存储不可用时忽略持久化失败
    }
  }

  const load = () => {
    const stored = readSortState(storageKey)
    if (stored && isAllowedField(stored.field)) sortState.value = stored
  }

  const clearSort = () => {
    sortState.value = { field: '', order: null }
    persist()
  }

  const updateSort = (column: string) => {
    if (!isAllowedField(column)) return
    const current = sortState.value
    if (current.field !== column) {
      sortState.value = { field: column, order: 'asc' }
    } else if (current.order === 'asc') {
      sortState.value = { field: column, order: 'desc' }
    } else {
      sortState.value = { field: '', order: null }
    }
    persist()
  }

  const sortedRequests = computed<RequestItem[]>(() => {
    const list = requests.value
    const fallbackIndices = options.getDisplayIndex
      ? null
      : new Map(list.map((request, index) => [request, index + 1] as const))
    const displayIndexOf = (request: RequestItem): number => {
      if (options.getDisplayIndex) return options.getDisplayIndex(request) || 0
      return fallbackIndices?.get(request) ?? 0
    }
    // 默认顺序：显示序号降序（最新加入的目标 / 最大序号置顶）
    const { field, order } = sortState.value
    if (!field || !order) {
      return [...list].sort((a, b) => displayIndexOf(b) - displayIndexOf(a))
    }
    const direction = order === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const aValue = field === 'displayIndex' ? displayIndexOf(a) : sortKeyOf(a, field)
      const bValue = field === 'displayIndex' ? displayIndexOf(b) : sortKeyOf(b, field)
      if (aValue < bValue) return -1 * direction
      if (aValue > bValue) return direction
      return 0
    })
  })

  const getSortIcon = (column: string): Component | null => {
    if (!isAllowedField(column)) return null
    if (sortState.value.field !== column) return DdSort
    return sortState.value.order === 'asc' ? DdArrowUp : DdArrowDown
  }

  load()
  if (options.sortableColumns) {
    watch(options.sortableColumns, (columns) => {
      if (sortState.value.field && !columns.includes(sortState.value.field)) clearSort()
    })
  }

  return {
    sortConfig: sortState,
    sortedRequests,
    updateSort,
    clearSort,
    getSortIcon
  }
}
