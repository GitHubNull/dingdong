<!--
  请求列表容器组件
  整合工具栏、过滤器、表格等子组件，替代原来的 EnhancedRequestListPanel
-->
<template>
  <div ref="containerRef" class="request-list-container">
    <!-- 工具栏 -->
    <RequestListToolbar
      :selected-count="selectedIds.size"
      :intercept-enabled="interceptEnabled"
      :intercept-queue-count="interceptQueue.length"
      @intercept-toggle="handleInterceptToggle"
      @bulk-delete="showDeleteConfirm = true"
      @send-to-repeater="sendToRepeater"
      @reset-sequence="handleResetSequence"
      @clear-history="handleClearHistory"
    />

    <!-- 过滤器 -->
    <RequestListFilters
      :filters="filters"
      :filtered-count="sortedAndFilteredRequests.length"
      :total-count="requestsData.length"
      @update:filters="updateFilters"
      @reset-filters="resetFilters"
    />

    <!-- 表格 -->
    <div class="flex-1 min-h-0">
    <RequestListTable
      :key="tableRefreshKey"
      :requests="orderedAndPaginatedRequests"
      :selected-ids="selectedIds"
      :current-selected-id="currentSelectedId"
      :sort-column="sortConfig.column"
      :sort-direction="sortConfig.direction"
      :column-widths="localColumnWidths"
      :visible-columns="localVisibleColumns"
      :show-columns="showColumns"
      :select-all-state="selectAllState"
      :is-indeterminate="isIndeterminate"
      :page-size="pageSize"
      :current-page="currentPage"
      :column-order="columnOrder"
      :display-mode="effectiveDisplayMode"
      @select-all="handleSelectAll"
      @row-select="handleRowSelect"
      @row-click="handleRowClick"
      @row-right-click="handleRowRightClick"
      @sort="handleSort"
      @column-resize="handleColumnResize"
      @column-reorder="handleColumnReorder"
      @open-column-config="handleOpenColumnConfig"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
    />
    </div>

    <div v-if="sortedAndFilteredRequests.length > 0" class="shrink-0 flex justify-end px-3 py-2 border-t border-gray-200">
      <GPagination
        :current="currentPage"
        :page-size="pageSize"
        :total="sortedAndFilteredRequests.length"
        :page-size-options="[50, 100, 200, 500]"
        show-size-changer
        show-total
        @change="handlePageChange"
        @page-size-change="handlePageSizeChange"
      />
    </div>

    <!-- 右键菜单 -->
    <RequestContextMenu
      :show="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :request="contextMenu.request"
      :selected-count="selectedIds.size"
      :is-multi-selection="selectedIds.size > 1"
      @send-to-repeater="handleSendToRepeater"
      @copy-request="copyRequest"
      @copy-url="copyUrl"
      @copy-curl="copyCurl"
      @copy-json="copyJson"
      @copy-python="copyPython"
      @copy-raw-http="copyRawHttp"
      @download-raw-http="downloadRawHttp"
      @add-note="handleAddNote"
      @set-color="handleSetColor"
      @delete="handleDeleteFromMenu"
      @batch-send-to-repeater="handleBatchSendToRepeater"
      @batch-delete="showDeleteConfirm = true"
      @batch-copy-urls="batchCopyUrls"
      @batch-copy-paths="batchCopyPaths"
      @mark-all="handleMarkAll"
      @close="closeContextMenu"
    />

    <!-- 删除确认、删除进度与撤销提示 -->
    <RequestListDeletionOverlay
      :confirm-show="showDeleteConfirm"
      :selected-count="selectedIds.size"
      :selected-items="selectedItems"
      :progress="deleteProgress"
      :recently-deleted="recentlyDeleted"
      @update:confirm-show="showDeleteConfirm = $event"
      @confirm="handleDeleteConfirmed"
      @undo="handleUndoDelete"
      @dismiss="clearUndoState"
    />

    <!-- 备注编辑对话框 -->
    <RequestListNoteDialog
      :show="noteDialog.show"
      :request="noteDialog.request"
      :note-text="noteText"
      @update:show="noteDialog.show = $event"
      @update:note-text="noteText = $event"
      @confirm="handleNoteConfirm"
    />

    <!-- 列配置模态框 -->
    <ColumnConfigModal
      :show="showColumnConfig"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      :current-display-mode="effectiveDisplayMode"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
      @update:display-mode="updateDisplayMode"
    />

    <!-- 拦截面板 -->
    <InterceptPanel
      v-if="interceptEnabled || interceptQueue.length > 0"
      :intercepted-requests="interceptQueue"
      :intercept-enabled="interceptEnabled"
      @toggle-intercept="handleInterceptToggle"
      @forward-request="handleForwardRequest"
      @drop-request="handleDropRequest"
      @forward-all="handleForwardAll"
      @edit-and-forward="handleEditAndForward"
    />

    <!-- Toast通知组件 -->
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RequestItem } from '../../services/api'
import { requestsStore } from '../../stores/requests'
import { useRequestFiltering } from '../../composables/useRequestFiltering'
import { useRequestListSelectionWiring } from './composables/useRequestListSelectionWiring'
import { useRequestListPaging } from './composables/useRequestListPaging'
import { useRequestListStoreActions } from './composables/useRequestListStoreActions'
import { useRequestListColumns } from './composables/useRequestListColumns'
import { useRequestListCopyActions } from './composables/useRequestListCopyActions'
import { useRequestMetadataActions } from './composables/useRequestMetadataActions'
import { useRequestListDeletion } from './composables/useRequestListDeletion'
import { useRequestListIntercept } from './composables/useRequestListIntercept'
import { useRequestListContextMenu } from './composables/useRequestListContextMenu'
import { useRequestListShortcuts } from './composables/useRequestListShortcuts'
import { useRequestListContainerWidth } from './composables/useRequestListContainerWidth'
import RequestListToolbar from './RequestListToolbar.vue'
import RequestListFilters from './RequestListFilters.vue'
import RequestListTable from './RequestListTable.vue'
import RequestContextMenu from './RequestContextMenu.vue'
import RequestListDeletionOverlay from './RequestListDeletionOverlay.vue'
import RequestListNoteDialog from './RequestListNoteDialog.vue'
import ColumnConfigModal from './config/ColumnConfigModal.vue'
import InterceptPanel from './InterceptPanelSimple.vue'
import GToast from '../ui/feedback/GToast.vue'
import GPagination from '../ui/navigation/GPagination.vue'

// Props
interface Props {
  /** 是否显示列配置 */
  showColumns?: boolean
  /** 初始页面大小 */
  initialPageSize?: number
}

const props = withDefaults(defineProps<Props>(), {
  showColumns: true,
  initialPageSize: 100
})

// Emits
interface Emits {
  (e: 'request-select', request: RequestItem): void
  (e: 'requests-delete', requestIds: string[]): void
  (e: 'send-to-repeater', requests: RequestItem[]): void
}

const emit = defineEmits<Emits>()

// 响应式数据
const requestsData = computed(() => requestsStore.requests.value)
const showColumnConfig = ref(false)

const {
  filters,
  sortConfig,
  sortedAndFilteredRequests,
  handleSort,
  resetFilters
} = useRequestFiltering(requestsData)

// 分页与过滤更新
const {
  pageSize,
  currentPage,
  orderedAndPaginatedRequests,
  updateFilters,
  handlePageChange,
  handlePageSizeChange
} = useRequestListPaging(sortedAndFilteredRequests, filters, props.initialPageSize)

// 选择与发送到重放器
const {
  selectedIds,
  currentSelectedId,
  selectedItems,
  isIndeterminate,
  selectAllState,
  handleSelectAll,
  clearSelection,
  handleRowSelect,
  handleRowClick,
  sendToRepeater,
  handleSendToRepeater,
  handleBatchSendToRepeater
} = useRequestListSelectionWiring({
  requests: sortedAndFilteredRequests,
  onRequestSelect: request => emit('request-select', request),
  onSendToRepeater: requests => emit('send-to-repeater', requests)
})

// 列配置与持久化
const {
  localColumnWidths,
  localVisibleColumns,
  columnOrder,
  effectiveDisplayMode,
  tableRefreshKey,
  refreshTable,
  handleColumnResize,
  updateVisibleColumns,
  handleColumnReorder,
  updateDisplayMode
} = useRequestListColumns()

// 复制、下载与批量复制
const {
  copyRequest,
  copyUrl,
  copyCurl,
  copyJson,
  copyPython,
  copyRawHttp,
  downloadRawHttp,
  batchCopyUrls,
  batchCopyPaths
} = useRequestListCopyActions(selectedItems)

// 备注与颜色标记
const {
  noteDialog,
  noteText,
  handleAddNote,
  handleSetColor,
  handleMarkAll,
  handleNoteConfirm
} = useRequestMetadataActions({ requestsData, selectedIds, refreshTable })

// 删除与撤销
const {
  showDeleteConfirm,
  deleteProgress,
  recentlyDeleted,
  handleDeleteConfirmed,
  deleteRequests,
  handleUndoDelete,
  clearUndoState
} = useRequestListDeletion({
  selectedIds,
  selectedItems,
  clearSelection,
  onDeleted: ids => emit('requests-delete', ids)
})

// 拦截队列
const {
  interceptEnabled,
  interceptQueue,
  handleInterceptToggle,
  handleForwardRequest,
  handleDropRequest,
  handleForwardAll,
  handleEditAndForward
} = useRequestListIntercept()

// 右键菜单与容器宽度
const { contextMenu, closeContextMenu, handleRowRightClick } = useRequestListContextMenu()
const { containerRef } = useRequestListContainerWidth()

// 键盘快捷键
useRequestListShortcuts({ selectedIds, showDeleteConfirm, clearSelection, handleSelectAll })

const handleDeleteFromMenu = (request: RequestItem) => {
  deleteRequests([String(request.id)])
}

const { handleResetSequence, handleClearHistory } = useRequestListStoreActions(clearSelection)

const handleOpenColumnConfig = () => {
  showColumnConfig.value = true
}
</script>

<style scoped src="./RequestListContainer.styles.css"></style>
