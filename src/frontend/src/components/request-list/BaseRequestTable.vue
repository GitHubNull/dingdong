<template>
  <div class="base-request-table">
    <!-- 表格工具栏 -->
    <div v-if="showMultiSelect || selectedCount > 0" class="table-toolbar">
      <div class="toolbar-left">
        <GCheckbox
          v-if="showMultiSelect"
          :model-value="isAllSelected"
          :indeterminate="isIndeterminate"
          @update:model-value="toggleSelectAll"
        >
          {{ t('request.batch.selectAll') }}
        </GCheckbox>
        <span v-if="selectedCount > 0" class="selection-info">
          {{ t('request.batch.selectedCount', { count: selectedCount }) }}
        </span>
      </div>
      
      <div class="toolbar-right">
        <GButton
          v-if="selectedCount > 0"
          variant="danger"
          size="sm"
          @click="handleBatchDelete"
        >
          <RiDeleteBinLine size="14" />
          {{ t('request.batch.deleteSelected') }}
        </GButton>
        <GButton
          v-if="selectedCount > 0 && showSendToRepeater"
          variant="primary"
          size="sm"
          @click="handleSendToRepeater"
        >
          <RiSendPlaneLine size="14" />
          {{ t('request.batch.sendToRepeater') }}
        </GButton>
      </div>
    </div>

    <!-- 表格主体 -->
    <GTable
      :columns="computedColumns"
      :dataSource="data"
      :loading="loading"
      :sortable="sortable"
      :row-key="rowKey"
      :max-height="maxHeight"
      :scroll-y="scrollY"
      :fill-height="fillHeight"
      @row-click="handleRowClick"
      @row-dblclick="handleRowDblClick"
      @row-right-click="handleRowRightClick"
      @sort-change="handleSortChange"
    >
      <!-- 自定义列插槽 -->
      <template #selection="{ record }">
        <GCheckbox
          v-if="showMultiSelect"
          :model-value="isSelected(record)"
          @update:model-value="toggleSelect(record, $event)"
          @click.stop
        />
      </template>

      <template #method="{ record }">
        <GBadge 
          :variant="getMethodVariant(record.method)"
          size="small"
        >
          {{ record.method }}
        </GBadge>
      </template>

      <template #status="{ record }">
        <GBadge 
          :variant="getStatusVariant(record.statusCode)"
          size="small"
        >
          {{ record.statusCode }}
        </GBadge>
      </template>

      <template #url="{ record }">
        <div class="url-cell" :title="record.url">
          {{ formatUrl(record.url) }}
        </div>
      </template>

      <template #contentType="{ record }">
        <span class="content-type">
          {{ formatContentType(record.contentType) }}
        </span>
      </template>

      <template #size="{ record }">
        <span class="size-text">
          {{ formatSize(record.responseSize || record.size) }}
        </span>
      </template>

      <template #duration="{ record }">
        <span class="duration-text">
          {{ formatDuration(record.duration) }}
        </span>
      </template>

      <template #time="{ record }">
        <span class="time-text">
          {{ formatTime(record.timestamp || record.time) }}
        </span>
      </template>

      <template #cell-actions="{ record }">
        <slot name="actions" :record="record">
          <div class="action-buttons">
            <GButton
              variant="icon"
              size="sm"
              icon-only
              @click.stop="handleSendSingle(record)"
              :title="t('request.batch.sendToRepeater')"
              :aria-label="t('request.batch.sendToRepeater')"
            >
              <RiSendPlaneLine size="14" />
            </GButton>
            <GButton
              variant="icon"
              size="sm"
              icon-only
              @click.stop="handleCopyUrl(record)"
              :title="t('request.batch.copyUrl')"
              :aria-label="t('request.batch.copyUrl')"
            >
              <RiFileCopyLine size="14" />
            </GButton>
            <GDropdown>
              <template #trigger>
                <GButton
                  variant="icon"
                  size="sm"
                  icon-only
                  :title="t('request.batch.moreActions')"
                  :aria-label="t('request.batch.moreActions')"
                >
                  <RiMore2Line size="14" />
                </GButton>
              </template>
              <template #content>
                <div class="dropdown-menu">
                  <a @click="handleCopyCurl(record)" class="dropdown-item">
                    <RiFileCopyLine size="14" />
                    {{ t('request.batch.copyAsCurl') }}
                  </a>
                  <a @click="handleExport(record)" class="dropdown-item">
                    <RiDownloadLine size="14" />
                    {{ t('request.batch.exportRequest') }}
                  </a>
                  <div class="dropdown-divider"></div>
                  <a @click="handleDelete(record)" class="dropdown-item text-red-600">
                    <RiDeleteBinLine size="14" />
                    {{ t('request.batch.deleteAction') }}
                  </a>
                </div>
              </template>
            </GDropdown>
          </div>
        </slot>
      </template>
    </GTable>

    <!-- 分页器 -->
    <div v-if="showPagination" class="table-pagination">
      <GPagination
        :current="currentPage"
        :total="total"
        :page-size="pageSize"
        :show-size-changer="true"
        :show-quick-jumper="true"
        :show-total="true"
        @change="handlePageChange"
        @size-change="handlePageSizeChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiDeleteBinLine, RiSendPlaneLine, RiFileCopyLine, RiMore2Line, RiDownloadLine } from '@remixicon/vue'
import GTable from '@/components/ui/display/GTable.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GBadge from '@/components/ui/display/GBadge.vue'
import GDropdown from '@/components/ui/feedback/GDropdown.vue'
import GPagination from '@/components/ui/navigation/GPagination.vue'
import type { TableColumn } from '@/components/ui/types'
import type { RequestItem } from '@/services/api'
import { useBaseTableSelection } from './composables/useBaseTableSelection'
import { useBaseTableFormatting } from './composables/useBaseTableFormatting'

interface Props {
  data: RequestItem[]
  columns: TableColumn[]
  loading?: boolean
  sortable?: boolean
  showMultiSelect?: boolean
  showSendToRepeater?: boolean
  showPagination?: boolean
  rowKey?: string
  maxHeight?: string
  scrollY?: boolean
  fillHeight?: boolean
  currentPage?: number
  pageSize?: number
  total?: number
}

interface Emits {
  (e: 'row-click', record: RequestItem): void
  (e: 'row-dblclick', record: RequestItem): void
  (e: 'row-right-click', record: RequestItem, event: MouseEvent): void
  (e: 'selection-change', selection: RequestItem[]): void
  (e: 'sort-change', sort: { field: string; order: 'asc' | 'desc' | null }): void
  (e: 'page-change', page: number): void
  (e: 'page-size-change', size: number): void
  (e: 'send-to-repeater', requests: RequestItem[]): void
  (e: 'delete', requests: RequestItem[]): void
  (e: 'copy-url', request: RequestItem): void
  (e: 'copy-curl', request: RequestItem): void
  (e: 'export', request: RequestItem): void
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  sortable: true,
  showMultiSelect: true,
  showSendToRepeater: true,
  showPagination: true,
  rowKey: 'id',
  scrollY: true,
  fillHeight: false,
  currentPage: 1,
  pageSize: 50,
  total: 0
})

const emit = defineEmits<Emits>()

const { t } = useI18n()

const {
  selectedCount,
  isAllSelected,
  isIndeterminate,
  isSelected,
  toggleSelect,
  toggleSelectAll,
  getSelectedRecords,
  clearSelection
} = useBaseTableSelection({
  data: () => props.data,
  rowKey: () => props.rowKey,
  emitSelectionChange: selection => emit('selection-change', selection)
})

// 计算属性
const computedColumns = computed(() => {
  const baseColumns = [...props.columns]
  
  // 添加选择列
  if (props.showMultiSelect) {
    baseColumns.unshift({
      key: 'selection',
      title: '',
      width: '50',
      fixed: 'left'
    })
  }
  
  return baseColumns
})

// 事件处理
const handleRowClick = (record: RequestItem) => {
  emit('row-click', record)
}

const handleRowDblClick = (record: RequestItem) => {
  emit('row-dblclick', record)
}

const handleRowRightClick = (record: RequestItem, _index: number, event: MouseEvent) => {
  emit('row-right-click', record, event)
}

const handleSortChange = (sortKey: string, sortOrder: 'asc' | 'desc' | null) => {
  emit('sort-change', { field: sortKey, order: sortOrder })
}

const handlePageChange = (page: number) => {
  emit('page-change', page)
}

const handlePageSizeChange = (size: number) => {
  emit('page-size-change', size)
}

const handleBatchDelete = () => {
  emit('delete', getSelectedRecords())
  clearSelection()
}

const handleSendToRepeater = () => {
  emit('send-to-repeater', getSelectedRecords())
}

const handleSendSingle = (record: RequestItem) => {
  emit('send-to-repeater', [record])
}

const handleCopyUrl = (record: RequestItem) => {
  emit('copy-url', record)
}

const handleCopyCurl = (record: RequestItem) => {
  emit('copy-curl', record)
}

const handleExport = (record: RequestItem) => {
  emit('export', record)
}

const handleDelete = (record: RequestItem) => {
  emit('delete', [record])
}

const {
  getMethodVariant,
  getStatusVariant,
  formatUrl,
  formatContentType,
  formatSize,
  formatDuration,
  formatTime
} = useBaseTableFormatting()
</script>

<style scoped src="./BaseRequestTable.styles.css"></style>
