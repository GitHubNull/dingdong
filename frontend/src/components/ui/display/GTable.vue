<template>
  <div class="g-table-wrapper">
    <!-- Table Header Controls -->
    <div v-if="showHeader" class="g-table__header">
      <div class="g-table__title">
        <slot name="title">
          <h3 v-if="title">{{ title }}</h3>
        </slot>
      </div>
      <div class="g-table__actions">
        <slot name="actions"></slot>
      </div>
    </div>

    <!-- Table Container -->
    <div class="g-table__container" style="max-height: 50vh; overflow: auto; width: 100%;">
      <table v-if="safeColumns.length > 0" :class="tableClasses" style="width: auto; min-width: max-content; table-layout: auto;">
        <!-- Table Head -->
        <thead class="g-table__head">
          <tr>
            <!-- Row Number Column -->
            <th v-if="showRowNumber" class="g-table__cell g-table__cell--row-number">
              序号
            </th>
            
            <!-- Selection Column -->
            <th v-if="rowSelection" class="g-table__cell g-table__cell--selection">
              <input 
                type="checkbox" 
                :checked="allSelected"
                :indeterminate="indeterminate"
                @change="handleSelectAll"
              />
            </th>
            
            <!-- Data Columns -->
            <th
              v-for="(column, index) in safeColumns"
              :key="column?.key || index"
              :class="['g-table__cell', 'g-table__cell--header', getHeaderCellClass(column), getDragClass(index)]"
              :style="{ width: (column?.width || '100px'), cursor: column?.sortable ? 'pointer' : 'default' }"
              :data-column="column?.key"
              :data-index="index"
              :draggable="props.columnDraggable"
              @click="handleHeaderClick(column)"
              @dragstart="handleDragStart($event, index, column?.key)"
              @dragover="handleDragOver($event, index)"
              @dragenter="handleDragEnter($event, index)"
              @dragleave="handleDragLeave($event)"
              @drop="handleDrop($event, index)"
              @dragend="handleDragEnd($event)"
            >
              <div class="g-table__header-content">
                <span>{{ column?.title || 'Unknown' }}</span>
                <RiArrowUpDownLine v-if="column?.sortable && (!sortKey || sortKey !== column?.key)" size="16" class="ml-1 text-gray-300" />
                <RiSortAsc v-else-if="column?.sortable && sortKey === column?.key && sortOrder === 'asc'" size="16" class="ml-1 text-blue-500" />
                <RiSortDesc v-else-if="column?.sortable && sortKey === column?.key && sortOrder === 'desc'" size="16" class="ml-1 text-blue-500" />
              </div>
              
              <!-- Column Resize Handle -->
              <div 
                v-if="showResizeHandle"
                class="g-table__resize-handle"
                @mousedown.prevent.stop="startResize($event, column?.key || '')"
                @click.prevent.stop
                @dblclick.prevent.stop
                title="拖拽调整列宽"
              >
                <RiDragMove2Line size="16" />
              </div>
            </th>
          </tr>
        </thead>

        <!-- Table Body -->
        <tbody class="g-table__body">
          <tr
            v-for="(record, index) in sortedData"
            :key="getRowKey(record, index)"
            :class="['g-table__row', { 'hover:bg-gray-50 cursor-pointer': true }, getRowColorClass(record)]"
            :style="getRowColorStyle(record)"
            @click="handleRowClick(record, index)"
            @contextmenu.prevent="handleRowRightClick(record, index, $event)"
            :title="`颜色: ${record?.color || '无'}, CSS: ${getRowColorClass(record)}`"
          >
            <!-- Row Number Cell -->
            <td v-if="showRowNumber" class="g-table__cell g-table__cell--row-number">
              {{ (props.rowNumberStart || 1) + index }}
            </td>
            
            <!-- Selection Cell -->
            <td v-if="rowSelection" class="g-table__cell g-table__cell--selection">
              <input 
                type="checkbox" 
                :checked="selectedRowKeys.includes(getRowKey(record, index))"
                @change="handleRowSelection(record, index, $event)"
              />
            </td>

            <!-- Data Cells -->
            <td
              v-for="column in safeColumns"
              :key="column?.key || 'col'"
              :class="['g-table__cell', getCellClass(record, column)]"
            >
              <slot
                v-if="record && typeof record === 'object'"
                :name="`cell-${column?.key || 'default'}`"
                :record="record"
                :value="getColumnValue(record, column)"
                :index="index"
              >
                {{ getColumnValue(record, column) }}
              </slot>
              <span v-else>-</span>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Empty State -->
      <div v-if="!sortedData || sortedData.length === 0" class="g-table__empty">
        <slot name="empty">
          <div class="text-gray-500 text-center py-8">
            <RiInboxLine size="64" class="mb-4 text-gray-300" />
            <p>暂无数据</p>
          </div>
        </slot>
      </div>
    </div>

    <!-- Table Footer -->
    <div v-if="pagination || $slots.footer" class="g-table__footer">
      <div class="g-table__info">
        <slot name="footer">
          <span v-if="rowSelection" class="text-sm text-gray-500">
            已选择 0 项
          </span>
        </slot>
      </div>
      
      <div v-if="pagination" class="g-table__pagination">
        <span class="text-sm text-gray-500">
          共 {{ sortedData.length }} 条记录
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { RiArrowUpDownLine, RiSortAsc, RiSortDesc, RiDragMove2Line, RiInboxLine } from '@remixicon/vue'

export interface TableColumn {
  key: string
  title: string
  dataIndex?: string
  width?: string
  align?: 'left' | 'center' | 'right'
  sortable?: boolean
  fixed?: 'left' | 'right'
  formatter?: (value: any, record: any) => string
}

interface Props {
  columns: TableColumn[]
  dataSource: any[]
  title?: string
  size?: 'small' | 'medium' | 'large'
  bordered?: boolean
  striped?: boolean
  hoverable?: boolean
  loading?: boolean
  rowKey?: string | ((record: any) => string)
  rowSelection?: boolean
  selectedRowKeys?: string[]
  pagination?: boolean
  showHeader?: boolean
  sticky?: boolean
  showRowNumber?: boolean
  rowNumberStart?: number
  columnDraggable?: boolean
  columnWidths?: Record<string, number>
  showResizeHandle?: boolean
  resizeHandleIcon?: string
  showBorder?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: 'medium',
  bordered: true,
  striped: false,
  hoverable: true,
  loading: false,
  rowKey: 'id',
  rowSelection: false,
  pagination: false,
  showHeader: true,
  sticky: false,
  showRowNumber: false,
  rowNumberStart: 1,
  columnDraggable: false,
  showResizeHandle: false,
  resizeHandleIcon: '',
  showBorder: true
})

const emit = defineEmits<{
  'row-click': [record: any, index: number]
  'row-right-click': [record: any, index: number, event: MouseEvent]
  'selection-change': [selectedRowKeys: (string | number)[], selectedRows: any[]]
  'select-all': [checked: boolean]
  'sort-change': [sortKey: string, sortOrder: 'asc' | 'desc' | null]
  'column-resize': [columnKey: string, width: number]
  'column-reorder': [newColumnOrder: string[]]
}>()

// 排序状态
const sortKey = ref<string>('')
const sortOrder = ref<'asc' | 'desc' | null>(null)

// 选择状态
const selectedRowKeys = ref<(string | number)[]>(props.selectedRowKeys || [])

// 全选状态计算
const allSelected = computed(() => {
  if (props.dataSource.length === 0) return false
  return props.dataSource.length > 0 && selectedRowKeys.value.length === props.dataSource.length
})

const indeterminate = computed(() => {
  return selectedRowKeys.value.length > 0 && selectedRowKeys.value.length < props.dataSource.length
})

// 列宽调整状态
const resizing = ref(false)
const resizeStartX = ref(0)
const resizeColumn = ref('')
const currentColumnWidths = ref<Record<string, number>>({})

// 列拖拽重排序状态
const dragging = ref(false)
const dragStartIndex = ref(-1)
const dragOverIndex = ref(-1)
const draggedColumn = ref<string>('')

// 初始化列宽
const initializeColumnWidths = () => {
  if (props.columnWidths) {
    currentColumnWidths.value = { ...props.columnWidths }
  } else if (props.columns) {
    props.columns.forEach(col => {
      if (col.key && col.width) {
        currentColumnWidths.value[col.key] = parseInt(col.width)
      }
    })
  }
}

// 组件挂载时初始化列宽
onMounted(() => {
  initializeColumnWidths()
})

// 监听props变化
watch(() => props.columnWidths, (newWidths) => {
  if (newWidths) {
    currentColumnWidths.value = { ...newWidths }
  }
}, { deep: true })

// 安全的数据和列，确保不会导致渲染错误
const safeColumns = computed(() => {
  if (!props.columns || !Array.isArray(props.columns)) {
    return []
  }
  return props.columns.filter(col => col && typeof col === 'object' && col.key).map(col => ({
    ...col,
    width: `${currentColumnWidths.value[col.key] || parseInt(col.width || '100')}px`
  }))
})

const safeData = computed(() => {
  if (!props.dataSource || !Array.isArray(props.dataSource)) {
    return []
  }
  return props.dataSource.filter(item => item != null && typeof item === 'object')
})

// 排序后的数据
const sortedData = computed(() => {
  if (!safeData.value.length) {
    return safeData.value
  }
  
  if (!sortKey.value || !sortOrder.value) {
    // 在返回前调试数据
    console.log('🎨 GTable sortedData 返回原始数据:', safeData.value.slice(0, 2))
    return safeData.value
  }

  const data = [...safeData.value]
  const column = safeColumns.value.find(col => col.key === sortKey.value)
  const key = column?.dataIndex || column?.key || sortKey.value

  const sorted = data.sort((a, b) => {
    const aVal = getColumnValue(a, { key, dataIndex: key } as TableColumn)
    const bVal = getColumnValue(b, { key, dataIndex: key } as TableColumn)
    
    let result = 0
    if (aVal < bVal) result = -1
    else if (aVal > bVal) result = 1
    
    return sortOrder.value === 'desc' ? -result : result
  })
  
  console.log('🎨 GTable sortedData 返回排序后数据:', sorted.slice(0, 2))
  return sorted
})

// Table classes
const tableClasses = computed(() => {
  const baseClasses = [
    'g-table',
    'w-full'
  ]
  
  if (props.bordered) {
    baseClasses.push('border border-gray-200')
  }

  if (props.size) {
    baseClasses.push(`g-table--${props.size}`)
  }

  return baseClasses.join(' ')
})

const getRowKey = (record: any, index: number): string | number => {
  if (typeof props.rowKey === 'function') {
    return props.rowKey(record)
  }
  return record[props.rowKey] || index
}

const getColumnValue = (record: any, column: TableColumn): any => {
  if (!record || !column) return ''
  const key = column.dataIndex || column.key
  
  // 直接从record中获取字段值，因为现在数据结构是标准的
  try {
    const value = record[key]
    return value !== undefined ? value : ''
  } catch (error) {
    return ''
  }
}

// 事件处理器
const handleHeaderClick = (column: TableColumn) => {
  if (column.sortable) {
    handleSort(column.key)
  }
}

const handleSort = (columnKey: string) => {
  if (sortKey.value === columnKey) {
    // Cycle through: asc -> desc -> null
    if (sortOrder.value === 'asc') {
      sortOrder.value = 'desc'
    } else if (sortOrder.value === 'desc') {
      sortOrder.value = null
      sortKey.value = ''
    } else {
      sortOrder.value = 'asc'
    }
  } else {
    sortKey.value = columnKey
    sortOrder.value = 'asc'
  }
  
  emit('sort-change', sortKey.value, sortOrder.value)
}


// 单元格样式类
const getCellClass = (record: any, column: TableColumn): string => {
  const classes = []
  
  if (column.align) {
    classes.push(`text-${column.align}`)
  }
  
  if (props.hoverable) {
    classes.push('hover:bg-gray-50')
  }
  
  // 根据数据类型添加特定样式
  const value = getColumnValue(record, column)
  if (typeof value === 'number') {
    classes.push('font-mono')
  }
  
  return classes.join(' ')
}

// 表头单元格样式类
const getHeaderCellClass = (column: TableColumn): string => {
  const classes = []
  
  if (column.sortable) {
    classes.push('cursor-pointer', 'select-none')
  }
  
  if (sortKey.value === column.key) {
    classes.push('bg-blue-50')
  }
  
  return classes.join(' ')
}

// 列宽调整功能
const startResize = (event: MouseEvent, columnKey: string) => {
  event.preventDefault()
  event.stopPropagation()
  
  resizing.value = true
  resizeColumn.value = columnKey
  resizeStartX.value = event.clientX
  
  document.addEventListener('mousemove', handleResize)
  document.addEventListener('mouseup', endResize)
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  
  // 添加拖拽时的视觉反馈
  const header = document.querySelector(`th[data-column="${columnKey}"]`)
  if (header) {
    header.classList.add('resizing')
  }
}

const handleResize = (event: MouseEvent) => {
  if (!resizing.value || !resizeColumn.value) return
  
  const deltaX = event.clientX - resizeStartX.value
  const column = safeColumns.value.find(col => col.key === resizeColumn.value)
  
  if (column) {
    const currentWidth = currentColumnWidths.value[resizeColumn.value] || parseInt(column.width || '100')
    const newWidth = Math.max(60, currentWidth + deltaX) // 最小宽度60px
    
    currentColumnWidths.value[resizeColumn.value] = newWidth
    
    // 立即更新DOM中的列宽
    const header = document.querySelector(`th[data-column="${resizeColumn.value}"]`) as HTMLElement
    if (header) {
      header.style.width = `${newWidth}px`
    }
    
    emit('column-resize', resizeColumn.value, newWidth)
  }
  
  resizeStartX.value = event.clientX
}

const endResize = () => {
  const columnKey = resizeColumn.value
  
  resizing.value = false
  resizeColumn.value = ''
  
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', endResize)
  document.body.style.cursor = 'default'
  document.body.style.userSelect = 'auto'
  
  // 移除拖拽时的视觉反馈
  const header = document.querySelector(`th[data-column="${columnKey}"]`)
  if (header) {
    header.classList.remove('resizing')
  }
}

// 行点击事件处理
const handleRowClick = (record: any, index: number) => {
  if (!record) return
  emit('row-click', record, index)
}

// 行右键点击事件处理
const handleRowRightClick = (record: any, index: number, event: MouseEvent) => {
  console.log('GTable 右键点击事件触发:', record, index)
  if (!record) return
  emit('row-right-click', record, index, event)
}

// 单个行选择处理
const handleRowSelection = (record: any, index: number, event: Event) => {
  const target = event.target as HTMLInputElement
  const checked = target.checked
  const rowKey = getRowKey(record, index)
  
  if (checked) {
    // 添加到选中列表
    if (!selectedRowKeys.value.includes(rowKey)) {
      selectedRowKeys.value.push(rowKey)
    }
  } else {
    // 从选中列表移除
    const keyIndex = selectedRowKeys.value.indexOf(rowKey)
    if (keyIndex > -1) {
      selectedRowKeys.value.splice(keyIndex, 1)
    }
  }
  
  emit('selection-change', selectedRowKeys.value, props.dataSource.filter((_, index) => 
    selectedRowKeys.value.includes(getRowKey(props.dataSource[index], index))
  ))
}

// 全选处理
const handleSelectAll = (event: Event) => {
  const target = event.target as HTMLInputElement
  const checked = target.checked
  
  if (checked) {
    // 全选 - 选择所有行
    selectedRowKeys.value = props.dataSource.map((record, index) => getRowKey(record, index))
  } else {
    // 取消全选
    selectedRowKeys.value = []
  }
  
  emit('select-all', checked)
  emit('selection-change', selectedRowKeys.value, props.dataSource.filter((_, index) => 
    selectedRowKeys.value.includes(getRowKey(props.dataSource[index], index))
  ))
}

// 行颜色标记样式
const getRowColorClass = (record: any): string => {
  // 添加更详细的调试信息
  console.log('🎨 GTable getRowColorClass 被调用:', { 
    recordId: record?.id, 
    color: record?.color,
    hasColor: !!record?.color,
    recordKeys: record ? Object.keys(record) : 'null',
    fullRecord: record
  })
  
  if (!record || !record.color) {
    console.log('🎨 GTable 没有颜色数据，返回空字符串')
    return ''
  }
  
  // 根据颜色生成对应的CSS类
  const colorMap: Record<string, string> = {
    '#ff4444': 'bg-red-50 border-l-4 border-red-400',
    '#44ff44': 'bg-green-50 border-l-4 border-green-400', 
    '#4444ff': 'bg-blue-50 border-l-4 border-blue-400',
    '#ffff44': 'bg-yellow-50 border-l-4 border-yellow-400'
  }
  
  const cssClass = colorMap[record.color] || ''
  console.log('🎨 GTable 返回CSS类:', cssClass, '对应颜色:', record.color)
  
  return cssClass
}

const getRowColorStyle = (record: any): Record<string, string> => {
  if (!record || !record.color) return {}
  
  console.log('🎨 GTable getRowColorStyle:', { 
    recordId: record.id, 
    color: record.color,
    isCustomColor: !['#ff4444', '#44ff44', '#4444ff', '#ffff44'].includes(record.color)
  })
  
  // 如果有自定义颜色，使用内联样式
  if (record.color && !['#ff4444', '#44ff44', '#4444ff', '#ffff44'].includes(record.color)) {
    const style = {
      backgroundColor: `${record.color}20`, // 20% opacity
      borderLeft: `4px solid ${record.color}`
    }
    console.log('🎨 GTable 返回内联样式:', style)
    return style
  }
  
  return {}
}

// 列拖拽重排序功能
const getDragClass = (index: number): string => {
  const classes = []
  
  if (dragging.value) {
    if (index === dragStartIndex.value) {
      classes.push('dragging')
    }
    if (index === dragOverIndex.value && index !== dragStartIndex.value) {
      classes.push('drag-over')
    }
  }
  
  return classes.join(' ')
}

const handleDragStart = (event: DragEvent, index: number, columnKey: string) => {
  if (!props.columnDraggable) return
  
  dragging.value = true
  dragStartIndex.value = index
  draggedColumn.value = columnKey
  
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', columnKey)
  }
}

const handleDragOver = (event: DragEvent, index: number) => {
  if (!dragging.value) return
  
  event.preventDefault()
  event.dataTransfer!.dropEffect = 'move'
  
  if (index !== dragStartIndex.value) {
    dragOverIndex.value = index
  }
}

const handleDragEnter = (event: DragEvent, _index: number) => {
  if (!dragging.value) return
  event.preventDefault()
}

const handleDragLeave = (event: DragEvent) => {
  // 只有在真正离开元素时才清除drag-over状态
  const target = event.target as HTMLElement
  const relatedTarget = event.relatedTarget as HTMLElement
  
  if (!target.contains(relatedTarget)) {
    dragOverIndex.value = -1
  }
}

const handleDrop = (event: DragEvent, dropIndex: number) => {
  if (!dragging.value || !props.columnDraggable) return
  
  event.preventDefault()
  
  const startIndex = dragStartIndex.value
  const endIndex = dropIndex
  
  if (startIndex !== endIndex) {
    // 重新排列列顺序
    const newColumnOrder = [...safeColumns.value.map(col => col.key)]
    const draggedItem = newColumnOrder.splice(startIndex, 1)[0]
    newColumnOrder.splice(endIndex, 0, draggedItem)
    
    emit('column-reorder', newColumnOrder)
  }
}

const handleDragEnd = (_event: DragEvent) => {
  dragging.value = false
  dragStartIndex.value = -1
  dragOverIndex.value = -1
  draggedColumn.value = ''
}
</script>

<style scoped>
.g-table-wrapper {
  @apply bg-white rounded-lg border border-gray-200 overflow-hidden;
}

.g-table__header {
  @apply flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50;
}

.g-table__title h3 {
  @apply text-lg font-semibold text-gray-900;
}

.g-table__actions {
  @apply flex items-center gap-2;
}

.g-table__container {
  @apply relative;
  max-height: 50vh;
  overflow-y: auto;
  overflow-x: auto;
  border: 1px solid #e5e7eb;
}

.g-table__container::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.g-table__container::-webkit-scrollbar-track {
  background: #f1f5f9;
  border-radius: 4px;
}

.g-table__container::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 4px;
}

.g-table__container::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

.g-table {
  @apply text-sm;
}

.g-table__head {
  @apply bg-gray-50 sticky top-0 z-20;
}

.g-table__cell {
  @apply px-4 py-3 border-b border-gray-200;
}

.g-table__cell--header {
  @apply font-semibold text-gray-700 relative;
}

.g-table__header-content {
  @apply flex items-center justify-between;
}

.g-table__resize-handle {
  @apply absolute right-0 top-0 h-full w-4 cursor-col-resize flex items-center justify-center;
  @apply hover:bg-blue-200 transition-all duration-200;
  opacity: 0.7;
  border-right: 2px solid transparent;
  z-index: 30;
  background: transparent;
  user-select: none;
  pointer-events: auto;
}

.g-table__resize-handle:hover {
  opacity: 1;
  border-right: 2px solid #3b82f6;
  background: rgba(59, 130, 246, 0.15);
}

.g-table__cell--header:hover .g-table__resize-handle {
  opacity: 1;
  background: rgba(59, 130, 246, 0.1);
  border-right: 1px solid #3b82f6;
}

.g-table__resize-handle i {
  @apply text-gray-500 text-xs;
  transition: color 0.2s;
}

.g-table__resize-handle:hover i {
  @apply text-blue-600;
}

/* 拖拽时的样式 */
.g-table__cell--header.resizing {
  @apply bg-blue-50 border-blue-300;
}

.g-table__cell--header.resizing .g-table__resize-handle {
  opacity: 1;
  border-right: 2px solid #3b82f6;
}

/* 列拖拽样式 */
.g-table__cell--header[draggable="true"] {
  cursor: grab;
}

.g-table__cell--header[draggable="true"]:active {
  cursor: grabbing;
}

.g-table__cell--header.dragging {
  @apply opacity-50 bg-blue-100 border-blue-300;
  cursor: grabbing;
  transform: rotate(2deg);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
}

.g-table__cell--header.drag-over {
  @apply bg-green-100 border-green-400;
  border-left: 3px solid #10b981;
  position: relative;
}

.g-table__cell--header.drag-over::before {
  content: '';
  position: absolute;
  left: -2px;
  top: 0;
  bottom: 0;
  width: 2px;
  background-color: #10b981;
  animation: pulse 1s infinite;
}

.g-table__cell--selection {
  @apply w-10 text-center;
}

.g-table__cell--row-number {
  @apply w-16 text-center bg-gray-50 text-gray-600 font-mono text-sm;
  position: sticky;
  left: 0;
  z-index: 1;
}

.g-table__row--striped {
  @apply bg-gray-50;
}

.g-table__row--hoverable:hover {
  @apply bg-blue-50;
}

.g-table__empty {
  @apply min-h-[200px] flex items-center justify-center;
}

.g-table__footer {
  @apply flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50;
}

/* Size variations */
.g-table--small .g-table__cell {
  @apply px-2 py-1 text-xs;
}

.g-table--large .g-table__cell {
  @apply px-6 py-4 text-base;
}
</style>