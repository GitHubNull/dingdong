<!--
  请求列表容器组件
  整合工具栏、过滤器、表格等子组件，替代原来的 EnhancedRequestListPanel
-->
<template>
  <div ref="containerRef" class="request-list-container">
    <!-- 工具栏（有选中项时显示批量操作） -->
    <RequestListToolbar
      v-if="selectedIds.size > 0"
      :selected-count="selectedIds.size"
      @bulk-delete="showDeleteConfirm = true"
      @send-to-repeater="sendToRepeater"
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
    <div ref="tableRootRef" class="flex-1 min-h-0">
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
      @selection-change="handleTableSelectionChange"
      @clear-selection="clearSelection"
      @clear-history="handleClearHistory"
      @reset-sequence="handleResetSequence"
      @row-click="handleRowClick"
      @row-right-click="handleRowRightClick"
      @sort="handleSort"
      @column-resize="handleColumnResize"
      @column-reorder="handleColumnReorder"
      @open-column-config="handleOpenColumnConfig"
      @open-overview="showOverview = true"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
    />
    </div>

    <div v-if="sortedAndFilteredRequests.length > 0" class="shrink-0 flex items-center justify-between px-2 py-1.5 border-t border-gray-200">
      <div class="flex items-center gap-1.5">
        <GDropdown placement="top-start">
          <template #trigger>
            <GButton
              variant="toolbar"
              size="xs"
              icon-only
              :loading="exporting"
              title="导出当前页为 XLSX"
              aria-label="导出当前页为 XLSX"
            >
              <template #icon>
                <RiFileExcel2Line size="14" />
              </template>
            </GButton>
          </template>
          <GDropdownItem
            :disabled="exporting || orderedAndPaginatedRequests.length === 0"
            @click="exportCurrentPage(false)"
          >
            导出当前页全部（{{ orderedAndPaginatedRequests.length }} 行）
          </GDropdownItem>
          <GDropdownItem
            :disabled="exporting || selectedOnPageCount === 0"
            @click="exportCurrentPage(true)"
          >
            仅导出选中（{{ selectedOnPageCount }} 行）
          </GDropdownItem>
        </GDropdown>

        <GDropdown placement="top-start">
          <template #trigger>
            <GButton
              variant="toolbar"
              size="xs"
              icon-only
              :loading="capturing"
              title="截图当前页表格"
              aria-label="截图当前页表格"
            >
              <template #icon>
                <RiScreenshotLine size="14" />
              </template>
            </GButton>
          </template>
          <GDropdownItem
            :disabled="capturing || orderedAndPaginatedRequests.length === 0"
            @click="saveScreenshot"
          >
            另存为 PNG
          </GDropdownItem>
          <GDropdownItem
            :disabled="capturing || orderedAndPaginatedRequests.length === 0"
            @click="copyScreenshot"
          >
            复制到剪贴板
          </GDropdownItem>
        </GDropdown>
      </div>

      <GPagination
        :current="currentPage"
        :page-size="pageSize"
        :total="sortedAndFilteredRequests.length"
        :page-size-options="[50, 100, 200, 500]"
        size="small"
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
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
    />

    <!-- 表格概览弹窗 -->
    <TableOverviewModal
      v-model="showOverview"
      :requests="sortedAndFilteredRequests"
      :visible-columns="localVisibleColumns"
      :column-widths="localColumnWidths"
      :column-order="columnOrder"
      :current-selected-id="currentSelectedId"
      @request-select="handleOverviewSelect"
      @open-column-config="handleOpenColumnConfig"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiFileExcel2Line, RiScreenshotLine } from '@remixicon/vue'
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
import { useRequestListContextMenu } from './composables/useRequestListContextMenu'
import { useRequestListShortcuts } from './composables/useRequestListShortcuts'
import { useRequestListContainerWidth } from './composables/useRequestListContainerWidth'
import { useRequestListExport } from './composables/useRequestListExport'
import RequestListToolbar from './RequestListToolbar.vue'
import RequestListFilters from './RequestListFilters.vue'
import RequestListTable from './RequestListTable.vue'
import RequestContextMenu from './RequestContextMenu.vue'
import RequestListDeletionOverlay from './RequestListDeletionOverlay.vue'
import RequestListNoteDialog from './RequestListNoteDialog.vue'
import ColumnConfigModal from './config/ColumnConfigModal.vue'
import TableOverviewModal from './TableOverviewModal.vue'
import GPagination from '../ui/navigation/GPagination.vue'
import GButton from '../ui/basic/GButton.vue'
import GDropdown from '../ui/feedback/GDropdown.vue'
import GDropdownItem from '../ui/feedback/GDropdownItem.vue'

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
  syncSelection,
  handleRowClick,
  sendToRepeater,
  handleSendToRepeater,
  handleBatchSendToRepeater
} = useRequestListSelectionWiring({
  requests: sortedAndFilteredRequests,
  onRequestSelect: request => emit('request-select', request),
  onSendToRepeater: requests => emit('send-to-repeater', requests)
})

// 表格勾选列同步到选择集合
const handleTableSelectionChange = (requestIds: string[]) => {
  if (requestIds.length) {
    syncSelection(requestIds)
  } else {
    clearSelection()
  }
}

// 列配置与持久化
const {
  localColumnWidths,
  localVisibleColumns,
  columnOrder,
  tableRefreshKey,
  refreshTable,
  handleColumnResize,
  updateVisibleColumns,
  handleColumnReorder
} = useRequestListColumns()

// 页脚导出/截图与表格概览
const tableRootRef = ref<HTMLElement | null>(null)
const showOverview = ref(false)

const {
  exporting,
  capturing,
  selectedOnPageCount,
  exportCurrentPage,
  saveScreenshot,
  copyScreenshot
} = useRequestListExport({
  pageRows: orderedAndPaginatedRequests,
  selectedIds,
  visibleColumns: localVisibleColumns,
  columnOrder,
  tableRootRef
})

const handleOverviewSelect = (request: RequestItem) => {
  handleRowClick(request, new MouseEvent('click'))
}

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
