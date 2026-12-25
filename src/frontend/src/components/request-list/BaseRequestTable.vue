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
          <DdDelete size="14" />
          {{ t('request.batch.deleteSelected') }}
        </GButton>
        <GButton
          v-if="selectedCount > 0 && showSendToRepeater"
          variant="primary"
          size="sm"
          @click="handleSendToRepeater"
        >
          <DdSend size="14" />
          {{ t('request.batch.sendToRepeater') }}
        </GButton>
      </div>
    </div>

    <!-- 表格主体 -->
    <GTable
      :columns="computedColumns"
      :dataSource="data"
      :loading="loading"
      :row-key="rowKey"
      :sort-key="sortKey"
      :sort-order="sortOrder"
      :max-height="maxHeight"
      :fill-height="fillHeight"
      @row-click="handleRowClick"
      @row-dblclick="handleRowDblClick"
      @row-right-click="handleRowRightClick"
      @sort-change="handleSortChange"
    >
      <!-- 自定义列插槽 -->
      <template #cell-index="{ record }">
        <slot name="index" :record="record">{{ record.index }}</slot>
      </template>

      <template #cell-method="{ record }">
        <slot name="method" :record="record">
          <GBadge :variant="getMethodVariant(record.method)" size="small">
            {{ record.method }}
          </GBadge>
        </slot>
      </template>

      <template #cell-url="{ record }">
        <slot name="url" :record="record">
          <div class="url-cell" :title="record.url">
            {{ formatUrl(record.url) }}
          </div>
        </slot>
      </template>

      <template #cell-statusCode="{ record }">
        <slot name="statusCode" :record="record">
          <GBadge :variant="getStatusVariant(record.statusCode)" size="small">
            {{ record.statusCode }}
          </GBadge>
        </slot>
      </template>

      <template #cell-duration="{ record }">
        <slot name="duration" :record="record">
          <span class="duration-text">{{ formatDuration(record.duration) }}</span>
        </slot>
      </template>

      <template #cell-replayTime="{ record }">
        <slot name="replayTime" :record="record" />
      </template>

      <template #cell-success="{ record }">
        <slot name="success" :record="record" />
      </template>

      <template #cell-responseSize="{ record }">
        <slot name="responseSize" :record="record" />
      </template>

      <template #cell-errorMessage="{ record }">
        <slot name="errorMessage" :record="record" />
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
              <DdSend size="14" />
            </GButton>
            <GButton
              variant="icon"
              size="sm"
              icon-only
              @click.stop="handleCopyUrl(record)"
              :title="t('request.batch.copyUrl')"
              :aria-label="t('request.batch.copyUrl')"
            >
              <DdCopy size="14" />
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
                  <DdMore size="14" />
                </GButton>
              </template>
              <template #content>
                <div class="dropdown-menu">
                  <a @click="handleCopyCurl(record)" class="dropdown-item">
                    <DdCopy size="14" />
                    {{ t('request.batch.copyAsCurl') }}
                  </a>
                  <a @click="handleExport(record)" class="dropdown-item">
                    <DdDownload size="14" />
                    {{ t('request.batch.exportRequest') }}
                  </a>
                  <div class="dropdown-divider"></div>
                  <a @click="handleDelete(record)" class="dropdown-item text-red-600">
                    <DdDelete size="14" />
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
import { DdCopy, DdDelete, DdDownload, DdMore, DdSend } from '@/components/ui/icon/ddCompatIcons'
import GTable from 'dingdong-ui/components/display/GTable.vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GBadge from 'dingdong-ui/components/display/GBadge.vue'
import GDropdown from 'dingdong-ui/components/feedback/GDropdown.vue'
import GPagination from 'dingdong-ui/components/navigation/GPagination.vue'
import type { TableColumn } from 'dingdong-ui'
import type { RequestItem } from '@/services/api'
import { useBaseTableSelection } from './composables/useBaseTableSelection'
import { useBaseTableFormatting } from './composables/useBaseTableFormatting'

interface Props {
  data: RequestItem[]
  columns: TableColumn[]
  loading?: boolean
  sortKey?: string
  sortOrder?: 'asc' | 'desc' | null
  showMultiSelect?: boolean
  showSendToRepeater?: boolean
  showPagination?: boolean
  rowKey?: string
  maxHeight?: string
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
  showMultiSelect: true,
  showSendToRepeater: true,
  showPagination: true,
  rowKey: 'id',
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
  formatDuration
} = useBaseTableFormatting()
</script>

<style scoped src="./BaseRequestTable.styles.css"></style>
