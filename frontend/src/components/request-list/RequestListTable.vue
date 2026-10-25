<!--
  请求列表表格组件
  提供列显示、排序、选择等功能
-->
<template>
  <!-- 智能列宽管理的表格容器 -->
  <div ref="containerRef" class="h-full w-full">
    <GTable 
    :columns="tableColumns"
    :dataSource="requests"
    :row-selection="true"
    :show-row-number="true"
    :column-draggable="true"
    :column-widths="currentColumnWidths"
    :show-resize-handle="true"
    :show-border="true"
    max-height="calc(100vh - 240px)"
    class="h-full overflow-auto"
    @row-click="handleRowClick"
    @row-right-click="handleRowRightClick"
    @selection-change="handleSelectionChange"
    @select-all="handleSelectAll"
    @column-reorder="handleColumnReorder"
    @sort-change="handleSortChange"
    @column-resize="handleColumnResize"
  >
    <!-- 使用GTable的cell slots实现自定义单元格渲染 -->
    <template #cell-method="{ record }">
      <span v-if="record" class="inline-flex items-center px-2 py-1 rounded text-xs font-medium"
            :class="{
              'bg-green-100 text-green-800': record?.method === 'GET',
              'bg-blue-100 text-blue-800': record?.method === 'POST',
              'bg-yellow-100 text-yellow-800': record?.method === 'PUT',
              'bg-red-100 text-red-800': record?.method === 'DELETE',
              'bg-gray-100 text-gray-800': !['GET', 'POST', 'PUT', 'DELETE'].includes(record?.method || '')
            }">
        {{ record?.method || '-' }}
      </span>
      <span v-else>-</span>
    </template>

    <template #cell-statusCode="{ record }">
      <span v-if="record" class="inline-flex items-center px-2 py-1 rounded text-xs font-medium"
            :class="{
              'bg-green-100 text-green-800': (record?.statusCode || 0) >= 200 && (record?.statusCode || 0) < 300,
              'bg-yellow-100 text-yellow-800': (record?.statusCode || 0) >= 300 && (record?.statusCode || 0) < 400,
              'bg-red-100 text-red-800': (record?.statusCode || 0) >= 400,
              'bg-gray-100 text-gray-800': !record?.statusCode
            }">
        {{ record?.statusCode || '-' }}
      </span>
    </template>

    <template #cell-url="{ record }">
      <span v-if="record" class="truncate max-w-xs" :title="record?.path || record?.url">
        {{ record?.path || record?.url || '-' }}
      </span>
    </template>

    <template #cell-host="{ record }">
      <span v-if="record" class="font-medium text-gray-900">{{ record?.host || '-' }}</span>
    </template>

    <!-- 核心字段的自定义渲染 -->
    <template #cell-dataSequence="{ record }">
      <span v-if="record && typeof record === 'object'" class="text-sm font-mono text-gray-700">
        {{ (record && record.dataSequence) || (record && record.id) || '-' }}
      </span>
    </template>

    <template #cell-targetPort="{ record }">
      <span v-if="record && typeof record === 'object'" class="text-sm text-gray-500">
        {{ (record && record.targetPort) || (record && record.url && record.url.startsWith('https') ? 443 : 80) }}
      </span>
    </template>

    <template #cell-dateTime="{ record }">
      <span v-if="record" class="text-xs text-gray-500">{{ new Date(record?.timestamp).toLocaleString() }}</span>
    </template>

    <template #cell-responseLength="{ record }">
      <span v-if="record" class="text-sm text-gray-600">{{ formatFileSize(record?.responseLength || record?.responseSize || 0) }}</span>
    </template>

    <template #cell-contentType="{ record }">
      <span v-if="record" class="text-xs text-gray-500 truncate max-w-24" :title="record?.contentType">
        {{ record?.contentType?.split(';')[0] || '-' }}
      </span>
    </template>

    <template #cell-hasParams="{ record }">
      <span v-if="record" class="text-center inline-flex justify-center w-full">
        <RiQuestionLine size="14" />
      </span>
      <span v-else class="text-gray-300">-</span>
    </template>

    <template #cell-isModified="{ record }">
      <span v-if="record" class="text-center inline-flex justify-center w-full">
        <RiEditLine size="14" />
      </span>
      <span v-else class="text-gray-300">-</span>
    </template>

    <template #cell-isTLS="{ record }">
      <span v-if="record" class="text-center inline-flex justify-center w-full">
        <RiLockLine v-if="record?.isTLS" size="14" />
        <RiLockUnlockLine v-else size="14" />
      </span>
    </template>

    <template #cell-fileExtension="{ record }">
      <span v-if="record" class="text-xs text-gray-600 uppercase font-mono">
        {{ record?.fileExtension || '-' }}
      </span>
    </template>


    <template #cell-ipAddress="{ record }">
      <span v-if="record" class="text-sm font-mono text-gray-700">{{ record?.ipAddress || '-' }}</span>
    </template>

    <template #cell-note="{ record }">
      <span v-if="record" class="text-xs text-gray-600 truncate max-w-32" :title="record?.note">
        {{ record?.note || '-' }}
      </span>
    </template>

    <template #cell-startTime="{ record }">
      <span v-if="record" class="text-xs text-gray-500">
        {{ record?.startTime ? new Date(record?.startTime).toLocaleTimeString() : '-' }}
      </span>
    </template>

    <template #cell-endTime="{ record }">
      <span v-if="record" class="text-xs text-gray-500">
        {{ record?.endTime ? new Date(record?.endTime).toLocaleTimeString() : '-' }}
      </span>
    </template>

    <template #cell-cookies="{ record }">
      <span v-if="record" class="text-xs text-gray-500 truncate max-w-24" :title="record?.cookies">
        {{ record?.cookies?.substring(0, 20) || '-' }}
      </span>
    </template>

    <template #cell-listenPort="{ record }">
      <span v-if="record" class="text-sm text-gray-600">8888</span>
    </template>

    <template #cell-pageTitle="{ record }">
      <span v-if="record" class="text-xs text-gray-600 truncate max-w-32" :title="record?.pageTitle">
        {{ record?.pageTitle || '-' }}
      </span>
    </template>

    <!-- 确保20个字段都有对应的渲染模板 -->

    <!-- 工具栏插槽 -->
    <template #actions v-if="showColumns">
      <GButton
        variant="toolbar"
        size="xs"
        @click="handleOpenColumnConfig"
        title="列显示配置"
      >
        <RiSettings4Line size="14" />
        列配置
      </GButton>
    </template>
  </GTable>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { RiQuestionLine, RiEditLine, RiLockLine, RiLockUnlockLine, RiSettings4Line } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import { REQUEST_COLUMNS, getColumnsForWidth, type WidthMode } from './config/columnDefinitions'
import { formatFileSize } from '../../utils/request-utils'
// 移除了单独的cell组件导入，现在使用GTable的slot系统
import GButton from '../ui/basic/GButton.vue'
import GTable from '../ui/display/GTable.vue'

interface Props {
  requests: RequestItem[]
  selectedIds: Set<string>
  currentSelectedId: string | null
  sortColumn: string
  sortDirection: 'asc' | 'desc'
  columnWidths: Record<string, number>
  visibleColumns: Record<string, boolean>
  showColumns: boolean
  selectAllState: boolean
  isIndeterminate: boolean
  pageSize?: number
  currentPage?: number
  columnOrder?: string[]
  displayMode?: WidthMode
}

interface Emits {
  (e: 'select-all', value: boolean): void
  (e: 'row-select', request: RequestItem, event: MouseEvent): void
  (e: 'row-click', request: RequestItem, event: MouseEvent): void
  (e: 'row-right-click', request: RequestItem, event: MouseEvent): void
  (e: 'sort', column: string): void
  (e: 'sort-change', sortKey: string, sortOrder: 'asc' | 'desc' | null): void
  (e: 'column-resize', column: string, width: number): void
  (e: 'column-reorder', newOrder: string[]): void
  (e: 'open-column-config'): void
  (e: 'page-change', page: number): void
  (e: 'page-size-change', size: number): void
  (e: 'config-change', config: {
    mode: WidthMode
    visibleColumns: string[]
    columnWidths: Record<string, number>
  }): void
}

const props = withDefaults(defineProps<Props>(), {
  pageSize: 100,
  currentPage: 1,
  columnOrder: () => REQUEST_COLUMNS.map(col => col.key),
  displayMode: 'standard'
})

const emit = defineEmits<Emits>()

// 容器宽度监听功能
const updateContainerWidth = () => {
  if (containerRef.value) {
    containerWidth.value = containerRef.value.clientWidth
    console.log(`📎 容器宽度更新: ${containerWidth.value}px`)
  }
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  updateContainerWidth()
  
  // 使用ResizeObserver监听容器宽度变化
  if (containerRef.value && window.ResizeObserver) {
    resizeObserver = new ResizeObserver(() => {
      updateContainerWidth()
    })
    resizeObserver.observe(containerRef.value)
  }
})

onUnmounted(() => {
  if (resizeObserver) {
    resizeObserver.disconnect()
  }
})

// 移除了不再需要的refs和状态，GTable会处理这些

// 使用新的17字段列配置

// 列配置状态
const currentColumnWidths = ref<Record<string, number>>({ ...props.columnWidths })

// 容器宽度监听
const containerRef = ref<HTMLElement>()
const containerWidth = ref(1200) // 默认宽度

// 智能列显示算法 - 根据容器宽度自动选择字段
const smartColumns = computed(() => {
  const availableWidth = containerWidth.value - 20 // 减去边距
  const { columns, totalWidth, mode } = getColumnsForWidth(availableWidth, false)
  
  console.log(`🧠 智能列宽分配 - 容器宽度: ${availableWidth}px, 模式: ${mode}, 显示字段: ${columns.length}/${REQUEST_COLUMNS.length}`)
  console.log('🔍 当前显示字段:', columns.map(col => col.key))
  console.log(`📊 预计总宽度: ${totalWidth}px`)
  
  return { columns, totalWidth, mode }
})

// GTable所需的列配置 - 使用智能列选择
const tableColumns = computed(() => {
  const filteredColumns = smartColumns.value.columns
  
  // 根据columnOrder排序列
  const columnMap = new Map(filteredColumns.map(col => [col.key, col]))
  const orderedColumns = props.columnOrder ? 
    props.columnOrder.map(key => columnMap.get(key)).filter(Boolean) as typeof filteredColumns :
    filteredColumns
  
  const finalColumns = orderedColumns.map(col => ({
    key: col.key,
    title: col.label,
    dataIndex: col.key,
    width: `${currentColumnWidths.value[col.key] || col.width}px`,
    align: 'left' as const,
    sortable: col.sortable,
    frozen: col.frozen
  }))
  
  return finalColumns
})

// 分页计算 - 简化版本，因为GTable有内置分页支持

// 处理GTable的选择变化事件
const handleSelectionChange = (selectedRowKeys: (string | number)[], _selectedRows: unknown[]) => {
  // 转发给父组件的选择处理逻辑
  console.log('📋 RequestListTable 选择变化:', selectedRowKeys.length, '个选中')
}

// 处理全选事件
const handleSelectAll = (checked: boolean) => {
  console.log('📋 RequestListTable 全选事件:', checked)
  emit('select-all', checked)
}

// 行点击 - 适配GTable的事件处理
const handleRowClick = (record: RequestItem, _index: number) => {
  // 模拟原有的MouseEvent
  const mouseEvent = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    view: window
  })
  emit('row-click', record, mouseEvent)
}

const handleRowRightClick = (record: RequestItem, index: number, event: MouseEvent) => {
  console.log('RequestListTable 右键点击事件接收:', record.id, index)
  emit('row-right-click', record, event)
}

// 打开列配置
const handleOpenColumnConfig = () => {
  emit('open-column-config')
}

// 处理列拖拽排序
const handleColumnReorder = (newOrder: string[]) => {
  emit('column-reorder', newOrder)
}

// 处理表格排序
const handleSortChange = (sortKey: string, sortOrder: 'asc' | 'desc' | null) => {
  emit('sort-change', sortKey, sortOrder)
}

// 处理列宽调整
const handleColumnResize = (columnKey: string, width: number) => {
  currentColumnWidths.value[columnKey] = width
  emit('column-resize', columnKey, width)
}
</script>