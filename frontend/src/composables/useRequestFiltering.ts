import { ref, computed, reactive, watch, type Ref } from 'vue'
import type { RequestItem } from '../services/api'
import { filterRequests } from './requestFilterUtils'
import { createDefaultFilterConfig, hasRemoteFilter, normalizeFilterConfig } from './requestFilterConfig'
import { useRemoteRequestFilter } from './useRemoteRequestFilter'
import { scopeStore } from '../stores/scope'
import { sortRequests } from './requestSortUtils'
import type { FilterConfig, SortConfig, UseRequestFilteringOptions } from './requestFilterTypes'

export type { FilterConfig, SortConfig, UseRequestFilteringOptions } from './requestFilterTypes'

export function useRequestFiltering(
  requests: Ref<RequestItem[]>,
  options: UseRequestFilteringOptions = {}
) {
  const {
    initialFilters = {},
    initialSort = { column: 'timestamp', direction: 'desc' },
    onFilterChange,
    onSortChange
  } = options

  const filters = reactive<FilterConfig>(normalizeFilterConfig(initialFilters))
  const sortConfig = ref<SortConfig>(initialSort)

  const locallyFilteredRequests = computed(() => filterRequests(requests.value, filters))
  const remoteFilter = useRemoteRequestFilter(
    locallyFilteredRequests,
    () => filters,
    { getItemRevision: options.getItemRevision }
  )
  const filteredRequests = computed(() => {
    if (!hasRemoteFilter(filters)) return locallyFilteredRequests.value
    return locallyFilteredRequests.value.filter(request => remoteFilter.matchedIds.value.has(String(request.id)))
  })
  const sortedAndFilteredRequests = computed(() => sortRequests(filteredRequests.value, sortConfig.value))

  watch(() => scopeStore.saved.value, () => {
    if (filters.advancedMode === 'settings' && filters.inScopeOnly) remoteFilter.invalidate()
  }, { deep: true })

  const handleSort = (column: string) => {
    if (sortConfig.value.column === column) {
      sortConfig.value.direction = sortConfig.value.direction === 'asc' ? 'desc' : 'asc'
    } else {
      sortConfig.value.column = column
      sortConfig.value.direction = 'desc'
    }
    onSortChange?.(sortConfig.value)
  }

  const getSortIconClass = (column: string) => {
    if (sortConfig.value.column !== column) return 'fas fa-sort'
    return sortConfig.value.direction === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'
  }

  const resetFilters = () => {
    Object.assign(filters, createDefaultFilterConfig())
  }

  const applyPresetFilter = (preset: Partial<FilterConfig>) => {
    Object.assign(filters, preset)
  }

  const getFilterStats = () => ({
    total: requests.value.length,
    filtered: filteredRequests.value.length,
    selected: 0
  })

  watch(
    () => ({ ...filters }),
    (newFilters) => {
      onFilterChange?.(newFilters, filteredRequests.value.length)
    },
    { deep: true }
  )

  return {
    filters,
    sortConfig,
    locallyFilteredRequests,
    filteredRequests,
    sortedAndFilteredRequests,
    remoteFilter,
    handleSort,
    getSortIconClass,
    resetFilters,
    applyPresetFilter,
    getFilterStats
  }
}
