<template>
  <div class="base-request-table">
    <!-- 表格工具栏 -->
    <div class="table-toolbar">
      <div class="toolbar-left">
        <GCheckbox
          v-if="showMultiSelect"
          :model-value="isAllSelected"
          :indeterminate="isIndeterminate"
          @update:model-value="toggleSelectAll"
        >
          全选
        </GCheckbox>
        <span v-if="selectedCount > 0" class="selection-info">
          已选择 {{ selectedCount }} 项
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
          删除选中
        </GButton>
        <GButton
          v-if="selectedCount > 0 && showSendToRepeater"
          variant="primary"
          size="sm"
          @click="handleSendToRepeater"
        >
          <RiSendPlaneLine size="14" />
          发送到重放器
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
      @row-click="handleRowClick"
      @row-dblclick="handleRowDblClick"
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
              title="发送到重放器"
              aria-label="发送到重放器"
            >
              <RiSendPlaneLine size="14" />
            </GButton>
            <GButton
              variant="icon"
              size="sm"
              icon-only
              @click.stop="handleCopyUrl(record)"
              title="复制URL"
              aria-label="复制URL"
            >
              <RiFileCopyLine size="14" />
            </GButton>
            <GDropdown>
              <template #trigger>
                <GButton
                  variant="icon"
                  size="sm"
                  icon-only
                  title="更多操作"
                  aria-label="更多操作"
                >
                  <RiMore2Line size="14" />
                </GButton>
              </template>
              <template #content>
                <div class="dropdown-menu">
                  <a @click="handleCopyCurl(record)" class="dropdown-item">
                    <RiFileCopyLine size="14" />
                    复制为cURL
                  </a>
                  <a @click="handleExport(record)" class="dropdown-item">
                    <RiDownloadLine size="14" />
                    导出请求
                  </a>
                  <div class="dropdown-divider"></div>
                  <a @click="handleDelete(record)" class="dropdown-item text-red-600">
                    <RiDeleteBinLine size="14" />
                    删除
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
import { computed, ref } from 'vue'
import { RiDeleteBinLine, RiSendPlaneLine, RiFileCopyLine, RiMore2Line, RiDownloadLine } from '@remixicon/vue'
import GTable from '@/components/ui/display/GTable.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GBadge from '@/components/ui/display/GBadge.vue'
import GDropdown from '@/components/ui/feedback/GDropdown.vue'
import GPagination from '@/components/ui/navigation/GPagination.vue'
import type { TableColumn } from '@/components/ui/types'
import type { RequestItem } from '@/services/api'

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
  currentPage?: number
  pageSize?: number
  total?: number
}

interface Emits {
  (e: 'row-click', record: RequestItem): void
  (e: 'row-dblclick', record: RequestItem): void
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
  currentPage: 1,
  pageSize: 50,
  total: 0
})

const emit = defineEmits<Emits>()

// 选择状态
const selectedItems = ref<Set<string>>(new Set())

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

const selectedCount = computed(() => selectedItems.value.size)

const isAllSelected = computed(() => {
  return props.data.length > 0 && selectedItems.value.size === props.data.length
})

const isIndeterminate = computed(() => {
  return selectedItems.value.size > 0 && selectedItems.value.size < props.data.length
})

// 选择相关方法
const getRowId = (record: RequestItem): string => {
  return String(record[props.rowKey as keyof RequestItem])
}

const isSelected = (record: RequestItem): boolean => {
  return selectedItems.value.has(getRowId(record))
}

const toggleSelect = (record: RequestItem, selected: boolean) => {
  const id = getRowId(record)
  if (selected) {
    selectedItems.value.add(id)
  } else {
    selectedItems.value.delete(id)
  }
  emitSelectionChange()
}

const toggleSelectAll = (selected: boolean) => {
  if (selected) {
    props.data.forEach(item => {
      selectedItems.value.add(getRowId(item))
    })
  } else {
    selectedItems.value.clear()
  }
  emitSelectionChange()
}

const emitSelectionChange = () => {
  const selection = props.data.filter(item =>
    selectedItems.value.has(getRowId(item))
  )
  emit('selection-change', selection)
}

// 事件处理
const handleRowClick = (record: RequestItem) => {
  emit('row-click', record)
}

const handleRowDblClick = (record: RequestItem) => {
  emit('row-dblclick', record)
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
  const selection = props.data.filter(item =>
    selectedItems.value.has(getRowId(item))
  )
  emit('delete', selection)
  selectedItems.value.clear()
}

const handleSendToRepeater = () => {
  const selection = props.data.filter(item =>
    selectedItems.value.has(getRowId(item))
  )
  emit('send-to-repeater', selection)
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

// 格式化方法
type BadgeVariant = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'method-get' | 'method-post' | 'method-put' | 'method-delete' | 'method-patch' | 'method-other' | 'status-success' | 'status-info' | 'status-warning' | 'status-danger' | 'status-default'

const getMethodVariant = (method: string): BadgeVariant => {
  switch (method?.toUpperCase()) {
    case 'GET': return 'success'
    case 'POST': return 'primary'
    case 'PUT': return 'warning'
    case 'DELETE': return 'danger'
    case 'PATCH': return 'info'
    default: return 'secondary'
  }
}

const getStatusVariant = (status: number): BadgeVariant => {
  if (status >= 200 && status < 300) return 'success'
  if (status >= 300 && status < 400) return 'info'
  if (status >= 400 && status < 500) return 'warning'
  if (status >= 500) return 'danger'
  return 'secondary'
}

const formatUrl = (url: string): string => {
  try {
    const urlObj = new URL(url)
    const path = urlObj.pathname + urlObj.search
    return path.length > 50 ? path.substring(0, 47) + '...' : path
  } catch {
    return url
  }
}

const formatContentType = (contentType: string): string => {
  if (!contentType) return '-'
  const mainType = contentType.split(';')[0]
  return mainType
}

const formatSize = (size: number): string => {
  if (!size) return '-'
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`
  return `${(size / (1024 * 1024)).toFixed(1)}MB`
}

const formatDuration = (duration: number): string => {
  if (!duration) return '-'
  if (duration < 1000) return `${duration}ms`
  return `${(duration / 1000).toFixed(2)}s`
}

const formatTime = (timestamp: number): string => {
  if (!timestamp) return '-'
  return new Date(timestamp).toLocaleTimeString()
}
</script>

<style scoped>
.base-request-table {
  @apply flex flex-col h-full;
}

.table-toolbar {
  @apply flex items-center justify-between p-3 border-b border-gray-200 bg-gray-50;
}

.toolbar-left {
  @apply flex items-center gap-3;
}

.toolbar-right {
  @apply flex items-center gap-2;
}

.selection-info {
  @apply text-sm text-gray-600;
}

.url-cell {
  @apply truncate max-w-xs;
}

.content-type {
  @apply text-xs text-gray-500;
}

.size-text,
.duration-text,
.time-text {
  @apply text-sm text-gray-600;
}

.action-buttons {
  @apply flex items-center gap-1;
}

.table-pagination {
  @apply p-3 border-t border-gray-200 bg-gray-50;
}

.dropdown-menu {
  @apply py-1 bg-white border border-gray-200 rounded-md shadow-lg;
}

.dropdown-item {
  @apply flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 cursor-pointer;
}

.dropdown-divider {
  @apply border-t border-gray-200 my-1;
}
</style>