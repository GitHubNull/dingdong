import { ref } from 'vue'
import type { RequestItem } from '@/services/api'
import type { SortConfig } from '@/composables/requestFilterTypes'

export type TrafficPanelViewMode = 'left-right' | 'top-bottom' | 'tabs'

/** 流量日志跨模块切换的会话内视图状态（仅内存）。 */
const selectedRequest = ref<RequestItem | null>(null)
const selectedIds = ref<Set<string>>(new Set())
const currentPage = ref(1)
const pageSize = ref(100)
const sortConfig = ref<SortConfig | null>(null)
const activeTabsSubTab = ref('list')
const viewMode = ref<TrafficPanelViewMode>('left-right')

function pruneSelection(requests: RequestItem[]): void {
  const validIds = new Set(requests.map((request) => String(request.id)))
  if (selectedRequest.value && !validIds.has(String(selectedRequest.value.id))) {
    selectedRequest.value = null
  }
  if (selectedIds.value.size > 0) {
    const next = new Set<string>()
    selectedIds.value.forEach((id) => {
      if (validIds.has(id)) next.add(id)
    })
    if (next.size !== selectedIds.value.size) selectedIds.value = next
  }
}

export const trafficViewStore = {
  selectedRequest,
  selectedIds,
  currentPage,
  pageSize,
  sortConfig,
  activeTabsSubTab,
  viewMode,
  pruneSelection
}
