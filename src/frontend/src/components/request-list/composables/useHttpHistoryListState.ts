import { watch, type ComputedRef, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import type { SortConfig } from '@/composables/requestFilterTypes'
import { httpHistoryViewStore } from '@/stores/httpHistoryView'
import {
  useRequestListSelectionWiring
} from './useRequestListSelectionWiring'
import { useRequestListPaging } from './useRequestListPaging'

/** HTTP 历史分页（页码/页大小跨模块切换保留）。 */
export function useHttpHistoryPaging(
  sortedAndFilteredRequests: ComputedRef<RequestItem[]>,
  filters: object,
  initialPageSize: number | undefined
) {
  return useRequestListPaging(sortedAndFilteredRequests, filters, initialPageSize, {
    pageSize: httpHistoryViewStore.pageSize,
    currentPage: httpHistoryViewStore.currentPage
  })
}

/** 记录 HTTP 历史排序变化（跨模块切换保留）。 */
export function rememberHttpHistorySort(sortConfig: Ref<SortConfig>): void {
  watch(sortConfig, value => {
    httpHistoryViewStore.sortConfig.value = { column: value.column, direction: value.direction }
  }, { deep: true })
}

/** HTTP 历史选择接线：选中行/勾选集合/详情对象存入会话内 store，模块重挂后恢复。 */
export function useHttpHistorySelectionWiring(
  options: Omit<
    Parameters<typeof useRequestListSelectionWiring>[0],
    'selectedIds' | 'currentSelectedId' | 'onClearSelection'
  >
) {
  return useRequestListSelectionWiring({
    ...options,
    selectedIds: httpHistoryViewStore.selectedIds,
    currentSelectedId: httpHistoryViewStore.currentRequestId,
    onClearSelection: () => { httpHistoryViewStore.selectedRequest.value = null }
  })
}
