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
      @send-to-intruder="handleBatchSendToIntruder"
      @send-to-mock="handleBatchSendToMock"
    />

    <!-- 过滤器（收缩 / 内联 / 浮窗三态） -->
    <RequestListFilters
      mode="collapsible"
      surface="httpHistory"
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
      @selection-change="$event.length ? syncSelection($event) : clearSelection()"
      @clear-selection="clearSelection"
      @clear-history="handleClearHistory"
      @reset-sequence="handleResetSequence"
      @row-click="handleRowClick"
      @row-right-click="handleRowRightClick"
      @sort="handleSort"
      @column-resize="handleColumnResize"
      @column-reorder="handleColumnReorder"
      @open-column-config="showColumnConfig = true"
      @open-overview="showOverview = true"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
    >
      <template #titleSuffix>
        <RequestListFiltersToggle surface="httpHistory" :filters="filters" />
      </template>
    </RequestListTable>
    </div>

    <RequestListFooter
      :exporting="exporting"
      :capturing="capturing"
      :selected-on-page-count="selectedOnPageCount"
      :page-rows-count="orderedAndPaginatedRequests.length"
      :current-page="currentPage"
      :page-size="pageSize"
      :total="sortedAndFilteredRequests.length"
      :updating="remoteFilter.updating.value"
      :unevaluated-count="remoteFilter.unevaluatedCount.value"
      :failed-count="remoteFilter.failedCount.value"
      :error="remoteFilter.error.value"
      :warnings="remoteFilter.warnings.value"
      @export="exportCurrentPage"
      @save-screenshot="saveScreenshot"
      @copy-screenshot="copyScreenshot"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
      @retry="remoteFilter.retry"
    />

    <!-- 右键菜单 -->
    <RequestContextMenu
      :show="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :request="contextMenu.request"
      :selected-count="selectedIds.size"
      :is-multi-selection="selectedIds.size > 1"
      :batch-response-disabled="!selectedItems.some(hasResponseData)"
      :plugin-menu="pluginMenu"
      @send-to-repeater="handleSendToRepeater"
      @send-to-intruder="handleSendToIntruder"
      @send-to-mock="handleSendToMock"
      @send-to-hammer="handleSendToHammer"
      @send-to-authz="handleSendToAuthz"
      @manual-pipeline="handleManualPipeline"
      @manual-pipeline-run="emit('request-select', $event)"
      @copy-request="copyRequest"
      @copy-url="copyUrl"
      @copy-curl="copyCurl"
      @copy-json="copyJson"
      @copy-python="copyPython"
      @copy-raw-http="copyRawHttp"
      @download-raw-http="downloadRawHttp"
      @add-note="handleAddNote"
      @set-color="handleSetColor"
      @delete="deleteRequests([String($event.id)])"
      @batch-send-to-repeater="handleBatchSendToRepeater"
      @batch-send-to-intruder="handleBatchSendToIntruder"
      @batch-send-to-mock="handleBatchSendToMock"
      @send-to-comparer="handleSendToComparer"
      @batch-send-to-comparer="handleBatchSendToComparer"
      @send-to-plugin="handleSendToPlugin"
      @session-replace="sessionMenu.handleSessionReplace"
      @session-switch="sessionMenu.handleSessionSwitch"
      @session-deactivate="sessionMenu.handleSessionDeactivate"
      @session-import="sessionMenu.handleSessionOpenImport"
      @session-update="sessionMenu.handleSessionOpenUpdate"
      @session-collect="sessionMenu.handleSessionCollect"
      @batch-delete="showDeleteConfirm = true"
      @batch-copy-urls="batchCopyUrls"
      @batch-copy-paths="batchCopyPaths"
      @mark-all="handleMarkAll"
      @close="closeContextMenu"
    />

    <!-- 会话管理：从报文导入 / 从报文更新（右键动作携带预填报文与目标会话） -->
    <SessionParseDialog v-model="sessionMenu.parseDialogOpen" :initial-raw="sessionMenu.sessionRaw" />
    <SessionUpdateDialog
      v-model="sessionMenu.updateDialogOpen"
      :session-id="sessionMenu.updateSessionId"
      :initial-raw="sessionMenu.sessionRaw"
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
      @reset-columns="resetColumnConfiguration"
    />

    <!-- 表格概览弹窗 -->
    <TableOverviewModal
      v-model="showOverview"
      :requests="sortedAndFilteredRequests"
      :visible-columns="localVisibleColumns"
      :column-widths="localColumnWidths"
      :column-order="columnOrder"
      :current-selected-id="currentSelectedId"
      @request-select="handleOverviewRequestSelect"
      @open-column-config="showColumnConfig = true"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { RequestItem } from '../../services/api'
import { requestsStore } from '../../stores/requests'
import { requestListFilterStore } from '../../stores/requestListFilters'
import { httpHistoryViewStore } from '../../stores/httpHistoryView'
import { intruderTargetsStore } from '../../stores/intruderTargets'
import { mockStore } from '../../stores/mock'
import { sendRequestToHammer } from '../hammer/sendToHammer'
import { sendRequestsToAuthz } from '../authz/sendToAuthz'
import { sendRequestsToComparer, hasResponseData } from '../comparer/sendToComparer'
import { useRequestPluginSend } from './composables/useRequestPluginSend'
import { useRequestFiltering } from '../../composables/useRequestFiltering'
import { rememberHttpHistorySort, useHttpHistoryPaging, useHttpHistorySelectionWiring } from './composables/useHttpHistoryListState'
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
import RequestListFiltersToggle from './RequestListFiltersToggle.vue'
import RequestListTable from './RequestListTable.vue'
import RequestContextMenu from './RequestContextMenu.vue'
import SessionParseDialog from '@/components/session/SessionParseDialog.vue'
import SessionUpdateDialog from '@/components/session/SessionUpdateDialog.vue'
import { useSessionMenuActions } from './composables/useSessionMenuActions'
import { pipelineManual } from '@/stores/pipelineManual'
import RequestListDeletionOverlay from './RequestListDeletionOverlay.vue'
import RequestListNoteDialog from './RequestListNoteDialog.vue'
import ColumnConfigModal from './config/ColumnConfigModal.vue'
import TableOverviewModal from './TableOverviewModal.vue'
import RequestListFooter from './RequestListFooter.vue'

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
  remoteFilter,
  handleSort,
  resetFilters
} = useRequestFiltering(requestsData, {
  initialFilters: requestListFilterStore.takeInitial(),
  initialSort: httpHistoryViewStore.sortConfig.value ?? undefined,
  getItemRevision: item => requestsStore.revisions.value[String(item.id)] || 0
})

watch(filters, value => requestListFilterStore.remember(value), { deep: true })
rememberHttpHistorySort(sortConfig)

// 分页与过滤更新（页码/页大小跨模块切换保留）
const {
  pageSize,
  currentPage,
  orderedAndPaginatedRequests,
  updateFilters,
  handlePageChange,
  handlePageSizeChange
} = useHttpHistoryPaging(sortedAndFilteredRequests, filters, props.initialPageSize)

// 选择与发送到重放器
const {
  selectedIds, currentSelectedId, selectedItems, isIndeterminate, selectAllState, handleSelectAll,
  clearSelection, setCurrent, syncSelection, handleRowClick, sendToRepeater, handleSendToRepeater,
  handleBatchSendToRepeater, handleSendToIntruder, handleBatchSendToIntruder, handleSendToMock,
  handleBatchSendToMock, handleSendToHammer, handleSendToAuthz, handleSendToComparer,
  handleBatchSendToComparer
} = useHttpHistorySelectionWiring({
  requests: sortedAndFilteredRequests,
  onRequestSelect: request => emit('request-select', request),
  onSendToRepeater: requests => emit('send-to-repeater', requests),
  onSendToIntruder: requests => { if (requests.length) void intruderTargetsStore.addTargets(requests) },
  onSendToMock: requests => { void mockStore.prefillFromRequests(requests) },
  onSendToHammer: requests => { if (requests.length) void sendRequestToHammer(requests[0]) },
  onSendToAuthz: requests => { void sendRequestsToAuthz(requests) },
  onSendToComparer: (requests, opts) => { if (requests.length) void sendRequestsToComparer(requests, opts) }
})

// 列配置与持久化
const {
  localColumnWidths,
  localVisibleColumns,
  columnOrder,
  tableRefreshKey,
  refreshTable,
  handleColumnResize, updateVisibleColumns, handleColumnReorder, resetColumnConfiguration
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

// 右键菜单、容器宽度与发送到插件（多选批量，否则右键请求）
const { contextMenu, closeContextMenu, handleRowRightClick } = useRequestListContextMenu()
const { containerRef } = useRequestListContainerWidth()
const { pluginMenu, handleSendToPlugin } = useRequestPluginSend({ selectedIds, selectedItems, contextMenu, closeContextMenu })

// 会话管理右键动作（替换发送/切换角色/导入/更新/采集字段）
const sessionMenu = useSessionMenuActions({
  contextMenu,
  onSendToRepeater: requests => emit('send-to-repeater', requests)
})

// 键盘快捷键
useRequestListShortcuts({ selectedIds, showDeleteConfirm, clearSelection, handleSelectAll })

const { handleResetSequence, handleClearHistory } = useRequestListStoreActions(clearSelection)

// 行右键「使用流水线处理…」：选中该行并打开全局手动执行弹窗
function handleManualPipeline(request: RequestItem): void {
  emit('request-select', request)
  pipelineManual.openRunDialog(request, 'request')
}

function handleOverviewRequestSelect(request: RequestItem): void {
  setCurrent(String(request.id))
  emit('request-select', request)
}
</script>

<style scoped src="./RequestListContainer.styles.css"></style>
