import { ref } from 'vue'
import type { RequestItem } from '@/services/api'
import type { SortConfig } from '@/composables/requestFilterTypes'

/**
 * HTTP 历史跨模块切换的会话内视图状态：
 * 当前选中行（行高亮）、勾选集合、详情对象、分页与排序。
 * 仅存内存，不跨重启持久化。
 */
const selectedRequest = ref<RequestItem | null>(null)
const currentRequestId = ref<string | null>(null)
const selectedIds = ref<Set<string>>(new Set())
const currentPage = ref(1)
const pageSize = ref(100)
const sortConfig = ref<SortConfig | null>(null)

/** 清理已不在请求列表中的选中项/详情（删除、清空或切工程后调用）。 */
function pruneSelection(requests: RequestItem[]): void {
  const validIds = new Set(requests.map((request) => String(request.id)))
  if (selectedIds.value.size > 0) {
    const next = new Set<string>()
    selectedIds.value.forEach((id) => {
      if (validIds.has(id)) next.add(id)
    })
    if (next.size !== selectedIds.value.size) selectedIds.value = next
  }
  if (currentRequestId.value !== null && !validIds.has(currentRequestId.value)) {
    currentRequestId.value = null
  }
  const selectedRequestId = selectedRequest.value ? String(selectedRequest.value.id) : null
  if (selectedRequestId !== null && !validIds.has(selectedRequestId)) {
    selectedRequest.value = null
  }
}

export const httpHistoryViewStore = {
  selectedRequest,
  currentRequestId,
  selectedIds,
  currentPage,
  pageSize,
  sortConfig,
  pruneSelection
}
