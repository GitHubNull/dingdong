import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'

interface PagingState {
  pageSize: Ref<number>
  currentPage: Ref<number>
}

export function useRequestListPaging(
  sortedAndFilteredRequests: ComputedRef<RequestItem[]>,
  filters: object,
  initialPageSize: number | undefined,
  state?: PagingState
) {
  const pageSize = state?.pageSize ?? ref(initialPageSize ?? 100)
  const currentPage = state?.currentPage ?? ref(1)

  // 根据列顺序和过滤排序的请求
  const orderedAndPaginatedRequests = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value
    return sortedAndFilteredRequests.value.slice(start, start + pageSize.value)
  })

  const updateFilters = (newFilters: Record<string, unknown>) => {
    Object.assign(filters, newFilters)
    currentPage.value = 1
  }

  const handlePageChange = (page: number) => {
    currentPage.value = page
  }

  const handlePageSizeChange = (size: number) => {
    pageSize.value = size
    currentPage.value = 1 // 重置到第一页
  }

  return {
    pageSize,
    currentPage,
    orderedAndPaginatedRequests,
    updateFilters,
    handlePageChange,
    handlePageSizeChange
  }
}
