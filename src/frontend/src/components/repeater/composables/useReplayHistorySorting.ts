import { ref } from 'vue'

export type ReplayHistorySortOrder = 'asc' | 'desc' | null

export interface ReplayHistorySortState {
  field: string
  order: ReplayHistorySortOrder
}

export const REPLAY_HISTORY_SORT_STORAGE_KEY = 'repeater.history.sort'

function readSortState(key: string): ReplayHistorySortState | null {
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

/** 重放历史排序状态：受控于 GTable 的 sort-change，持久化到 localStorage。 */
export function useReplayHistorySorting(storageKey = REPLAY_HISTORY_SORT_STORAGE_KEY) {
  const sortState = ref<ReplayHistorySortState>({ field: '', order: null })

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

  const clearSort = () => {
    sortState.value = { field: '', order: null }
    persist()
  }

  const handleSortChange = (sort: { field: string; order: ReplayHistorySortOrder }) => {
    if (!sort.field || !sort.order) {
      clearSort()
      return
    }
    sortState.value = { field: sort.field, order: sort.order }
    persist()
  }

  const validateSortableFields = (fields: string[]) => {
    if (sortState.value.field && !fields.includes(sortState.value.field)) clearSort()
  }

  const stored = readSortState(storageKey)
  if (stored) sortState.value = stored

  return {
    sortState,
    handleSortChange,
    clearSort,
    validateSortableFields
  }
}
