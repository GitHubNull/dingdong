import { ref, computed, reactive, watch, type Ref } from 'vue'
import type { RequestItem } from '../services/api'
import { filterRequests } from './requestFilterUtils'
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

  const filters = reactive<FilterConfig>({
    search: '',
    method: '',
    host: '',
    statusCode: '',
    contentType: '',
    ...initialFilters
  })
  const sortConfig = ref<SortConfig>(initialSort)

  const filteredRequests = computed(() => filterRequests(requests.value, filters))
  const sortedAndFilteredRequests = computed(() => sortRequests(filteredRequests.value, sortConfig.value))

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
    Object.assign(filters, {
      search: '',
      method: '',
      host: '',
      statusCode: '',
      contentType: '',
      timeRange: undefined,
      sizeRange: undefined
    })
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
    filteredRequests,
    sortedAndFilteredRequests,
    handleSort,
    getSortIconClass,
    resetFilters,
    applyPresetFilter,
    getFilterStats
  }
}
