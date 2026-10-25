<template>
  <div class="original-request-list">
    <!-- 过滤器区域 - 复用代理拦截页面的过滤器 -->
    <FilterComponent 
      :config="filterConfig"
      :model-value="filters"
      @update:model-value="updateFilters"
      @filter-change="emitFilterChange"
    />

    <!-- 请求列表 -->
    <div class="request-list-container">
      <!-- 提示信息和配置按钮 -->
      <div class="drag-hint">
        <div class="hint-content">
          <RiInformationLine size="14" />
          <span>拖拽列标题可调整显示顺序</span>
        </div>
        <div class="action-buttons">
          <button
            class="delete-btn"
            @click="handleDeleteSelected"
            :disabled="selectedIds.size === 0"
            title="删除选中的请求"
          >
            <RiDeleteBinLine size="14" />
            <span>删除选中</span>
          </button>
          <button class="config-btn" @click="showColumnConfig = true" title="列显示配置">
            <RiSettingsLine size="14" />
            <span>列配置</span>
          </button>
        </div>
      </div>
      
      <div class="list-header" ref="headerRef">
        <div class="header-cell checkbox-cell">
          <input 
            type="checkbox" 
            :checked="selectAllState" 
            :indeterminate="isIndeterminate"
            @click.stop="handleSelectAll(($event.target as HTMLInputElement).checked)"
          />
        </div>
        
        <div 
          v-for="(column, index) in visibleColumnList" 
          :key="column.key"
          class="header-cell sortable"
          :class="[
            column.className,
            {
              'dragging': draggingColumnIndex === index,
              'drop-target': dropTargetIndex === index && dropTargetIndex !== draggingColumnIndex
            }
          ]"
          :style="{ width: column.width + 'px' }"
          draggable="true"
          @click="column.sortable ? handleSort(column.key) : null"
          @dragstart="startColumnDrag(index, $event)"
          @dragend="endColumnDrag"
          @dragover="handleColumnDragOver($event)"
          @dragenter="handleColumnDragEnter(index)"
          @drop="handleColumnDrop(index, $event)"
        >
          <div class="header-content">
            <div class="drag-handle">
              <RiDraggable size="14" />
            </div>
            <span class="header-text">{{ column.label }}</span>
            <component :is="getSortIcon(column.key)" size="12" class="sort-icon" />
          </div>
          <div class="column-resizer" @mousedown="startColumnResize(column.key, $event)"></div>
        </div>
      </div>
      
      <div class="list-body" ref="listRef" @scroll="handleListScroll">
        <div 
          v-for="(request, index) in sortedRequests" 
          :key="request.id"
          class="request-row"
          :class="{ 'selected': isSelected(String(request.id)) }"
          @click="handleRowClick(request, $event)"
        >
          <div class="cell checkbox-cell">
            <input 
              type="checkbox" 
              :checked="isSelected(String(request.id))"
              @click.stop="handleRowSelect(request, $event)"
            />
          </div>
          
          <!-- 动态列 -->
          <div 
            v-for="column in visibleColumnList" 
            :key="column.key"
            class="cell"
            :class="column.className"
            :style="{ width: column.width + 'px' }"
            :title="getCellTooltip(request, column.key)"
          >
            <span v-if="column.key === 'dataSequence'">{{ request.sequence_number || index + 1 }}</span>
            <span v-else-if="column.key === 'method'" class="method-badge" :class="getMethodClass(request.method)">
              {{ request.method }}
            </span>
            <span v-else-if="column.key === 'host'">{{ request.host }}</span>
            <span v-else-if="column.key === 'path'">{{ request.path }}</span>
            <span v-else-if="column.key === 'url'" class="url-text">{{ getDisplayUrl(request) }}</span>
            <span v-else-if="column.key === 'statusCode'" class="status-badge" :class="getStatusClass(request.statusCode)">
              {{ request.statusCode || '-' }}
            </span>
            <span v-else-if="column.key === 'timestamp'">{{ formatTime(request.timestamp) }}</span>
            <span v-else-if="column.key === 'responseTime'">{{ request.responseTime ? request.responseTime + 'ms' : '-' }}</span>
            <span v-else-if="column.key === 'requestSize'">{{ request.requestSize ? formatBytes(request.requestSize) : '-' }}</span>
            <span v-else-if="column.key === 'responseSize'">{{ request.responseSize ? formatBytes(request.responseSize) : '-' }}</span>
            <span v-else-if="column.key === 'contentType'">{{ request.contentType || '-' }}</span>
            <span v-else>{{ getFieldValue(request, column.key) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-if="sortedRequests.length === 0" class="empty-state">
      <RiInboxLine size="32" class="empty-icon" />
      <p>暂无请求数据</p>
      <p class="empty-hint">请先在代理抓包页面捕获一些请求</p>
    </div>
    
    <!-- 列配置模态框 -->
    <RepeaterColumnConfigModal
      :show="showColumnConfig"
      list-type="original"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      :current-display-mode="currentWidthMode"
      :columns="ORIGINAL_REQUEST_COLUMNS"
      :required-columns="REQUIRED_ORIGINAL_COLUMNS"
      :mode-descriptions="ORIGINAL_WIDTH_MODE_DESCRIPTIONS"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
      @update:display-mode="updateDisplayMode"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import type { Component } from 'vue'
import { RiInformationLine, RiDeleteBinLine, RiSettingsLine, RiDraggable, RiArrowUpDownLine, RiArrowUpLine, RiArrowDownLine, RiInboxLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import FilterComponent from '../common/FilterComponent.vue'
import { getFilterConfig } from '../../utils/filterConfigs'
import { useRequestSelection } from '../../composables/useRequestSelection'
import {
  ORIGINAL_REQUEST_COLUMNS,
  REQUIRED_ORIGINAL_COLUMNS,
  ORIGINAL_WIDTH_MODE_DESCRIPTIONS,
  type OriginalWidthMode
} from './config/originalRequestColumns'
import RepeaterColumnConfigModal from './config/RepeaterColumnConfigModal.vue'

// Refs for scroll synchronization
const headerRef = ref<HTMLElement>()
const listRef = ref<HTMLElement>()

// Props
const props = defineProps<{
  requests: RequestItem[]
  selectedId: string | number | null
}>()

// Emits
const emit = defineEmits<{
  select: [request: RequestItem]
  multiSelect: [requests: RequestItem[]]
  filterChange: [filter: {
    search: string
    method: string
    host: string
    statusCode: string
  }]
  deleteSelected: [requestIds: (string | number)[]]
}>()

// 过滤器配置
const filterConfig = getFilterConfig('repeaterOriginal')

// 过滤器状态
const filters = reactive({
  search: '',
  method: '',
  host: '',
  statusCode: ''
})

// 列配置状态
const showColumnConfig = ref(false)
const currentWidthMode = ref<OriginalWidthMode>('standard')
const localColumnWidths = ref<Record<string, number>>({})
const localVisibleColumns = ref<Record<string, boolean>>({})
const columnOrder = ref<string[]>(ORIGINAL_REQUEST_COLUMNS.map(col => col.key))

// 排序状态
const sortConfig = ref({ column: '', direction: 'asc' as 'asc' | 'desc' })

// 列拖拽状态
const draggingColumnIndex = ref<number | null>(null)
const dropTargetIndex = ref<number | null>(null)

// 初始化列配置
ORIGINAL_REQUEST_COLUMNS.forEach(col => {
  localColumnWidths.value[col.key] = col.width
  localVisibleColumns.value[col.key] = true
})

// 确保必选字段始终显示
REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
  localVisibleColumns.value[key] = true
})

// 可见列列表
const visibleColumnList = computed(() => {
  const columnMap = new Map(ORIGINAL_REQUEST_COLUMNS.map(col => [col.key, col]))
  
  return columnOrder.value
    .map(key => columnMap.get(key))
    .filter(col => {
      if (!col) return false
      return localVisibleColumns.value[col.key] !== false
    })
    .map(col => ({
      ...col!,
      width: localColumnWidths.value[col!.key] || col!.width
    }))
})

// 排序后的请求数据
const sortedRequests = computed(() => {
  if (!sortConfig.value.column) {
    return props.requests
  }
  
  const sorted = [...props.requests].sort((a, b) => {
    const column = sortConfig.value.column
    let aValue = getFieldValueForSort(a, column)
    let bValue = getFieldValueForSort(b, column)
    
    // 处理数字类型
    if (typeof aValue === 'string' && !isNaN(Number(aValue))) {
      aValue = Number(aValue)
    }
    if (typeof bValue === 'string' && !isNaN(Number(bValue))) {
      bValue = Number(bValue)
    }
    
    // 处理日期类型
    if (column === 'timestamp' || column === 'replayTime') {
      aValue = new Date(aValue).getTime()
      bValue = new Date(bValue).getTime()
    }
    
    // 比较逻辑
    if (aValue < bValue) {
      return sortConfig.value.direction === 'asc' ? -1 : 1
    }
    if (aValue > bValue) {
      return sortConfig.value.direction === 'asc' ? 1 : -1
    }
    return 0
  })
  
  return sorted
})

// 使用多选功能
const requestsRef = computed(() => sortedRequests.value)
const {
  selectedIds,
  selectAllState,
  isIndeterminate,
  toggleSelection,
  handleSelectAll,
  isSelected,
  clearSelection
} = useRequestSelection(requestsRef, {
  onSelectionChange: (_ids, items) => {
    if (items.length === 1) {
      emit('select', items[0])
    } else {
      emit('multiSelect', items)
    }
  }
})

// 方法
const handleRowSelect = (request: RequestItem, event: MouseEvent) => {
  toggleSelection(String(request.id), event)
}

const handleRowClick = (request: RequestItem, event: MouseEvent) => {
  if (!event.ctrlKey && !event.shiftKey) {
    emit('select', request)
  } else {
    toggleSelection(String(request.id), event)
  }
}

const updateFilters = (newFilters: any) => {
  Object.assign(filters, newFilters)
}

const emitFilterChange = (filterData: any) => {
  emit('filterChange', {
    search: filterData.search,
    method: filterData.method,
    host: filterData.host,
    statusCode: filterData.statusCode
  })
}

const handleDeleteSelected = () => {
  if (selectedIds.value.size === 0) {
    return
  }

  const count = selectedIds.value.size
  const message = `确定要删除选中的 ${count} 个请求吗？`
  
  if (confirm(message)) {
    emit('deleteSelected', [...selectedIds.value])
    clearSelection()
  }
}

const getMethodClass = (method: string) => {
  if (!method) return 'method-unknown'
  return `method-${method.toLowerCase()}`
}

const getStatusClass = (statusCode: number) => {
  if (!statusCode || statusCode === 0) return 'status-pending'
  if (statusCode >= 200 && statusCode < 300) return 'status-success'
  if (statusCode >= 300 && statusCode < 400) return 'status-redirect'
  if (statusCode >= 400 && statusCode < 500) return 'status-client-error'
  if (statusCode >= 500) return 'status-server-error'
  return 'status-unknown'
}

const getFullUrl = (request: RequestItem) => {
  return `${request.host}${request.path}`
}

const getDisplayUrl = (request: RequestItem) => {
  const fullUrl = getFullUrl(request)
  return fullUrl.length > 60 ? fullUrl.substring(0, 60) + '...' : fullUrl
}

const formatTime = (timestamp: Date | string) => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'
  
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  
  return `${hours}:${minutes}:${seconds}`
}

// 格式化字节大小
const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

// 获取单元格提示
const getCellTooltip = (request: RequestItem, columnKey: string) => {
  switch (columnKey) {
    case 'url':
      return getFullUrl(request)
    case 'method':
      return `${request.method} 请求`
    case 'statusCode':
      return `状态码: ${request.statusCode}`
    case 'host':
      return request.host
    case 'path':
      return request.path
    default:
      return ''
  }
}

// 获取字段值的通用方法
const getFieldValue = (request: RequestItem, key: string) => {
  const value = (request as any)[key]
  return value !== undefined && value !== null ? String(value) : '-'
}

// 获取排序用的字段值
const getFieldValueForSort = (request: RequestItem, key: string) => {
  switch (key) {
    case 'dataSequence':
      return request.sequence_number || 0
    case 'method':
      return request.method || ''
    case 'host':
      return request.host || ''
    case 'path':
      return request.path || ''
    case 'url':
      return getFullUrl(request)
    case 'statusCode':
      return request.statusCode || 0
    case 'timestamp':
      return request.timestamp || ''
    case 'responseTime':
      return request.responseTime || 0
    case 'requestSize':
      return request.requestSize || 0
    case 'responseSize':
      return request.responseSize || 0
    case 'contentType':
      return request.contentType || ''
    default:
      return (request as any)[key] || ''
  }
}

// 排序处理
const handleSort = (column: string) => {
  console.log('排序请求:', column, '拖拽状态:', draggingColumnIndex.value)
  
  // 确保不是在拖拽状态下
  if (draggingColumnIndex.value === null) {
    if (sortConfig.value.column === column) {
      sortConfig.value.direction = sortConfig.value.direction === 'asc' ? 'desc' : 'asc'
    } else {
      sortConfig.value.column = column
      sortConfig.value.direction = 'asc'
    }
    
    console.log('排序配置更新:', sortConfig.value)
  } else {
    console.log('由于拖拽状态，排序被阻止')
  }
}

// 获取排序图标
const getSortIcon = (column: string): Component => {
  if (sortConfig.value.column !== column) {
    return RiArrowUpDownLine
  }
  return sortConfig.value.direction === 'asc' ? RiArrowUpLine : RiArrowDownLine
}

// 列宽调整
const startColumnResize = (column: string, event: MouseEvent) => {
  event.preventDefault()
  event.stopPropagation()
  
  const startX = event.clientX
  const startWidth = localColumnWidths.value[column] || ORIGINAL_REQUEST_COLUMNS.find(c => c.key === column)?.width || 100
  
  const handleMouseMove = (e: MouseEvent) => {
    const deltaX = e.clientX - startX
    const newWidth = Math.max(50, startWidth + deltaX)
    localColumnWidths.value[column] = newWidth
  }
  
  const handleMouseUp = () => {
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', handleMouseUp)
    // 保存列宽变化
    saveColumnWidths()
  }
  
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
}

// 列拖拽处理
const startColumnDrag = (index: number, event: DragEvent) => {
  draggingColumnIndex.value = index
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', index.toString())
  }
  event.stopPropagation()
}

const endColumnDrag = () => {
  draggingColumnIndex.value = null
  dropTargetIndex.value = null
}

const handleColumnDragOver = (event: DragEvent) => {
  event.preventDefault()
  event.dataTransfer!.dropEffect = 'move'
}

const handleColumnDragEnter = (index: number) => {
  if (draggingColumnIndex.value !== null && draggingColumnIndex.value !== index) {
    dropTargetIndex.value = index
  }
}

const handleColumnDrop = (targetIndex: number, event: DragEvent) => {
  event.preventDefault()
  
  if (draggingColumnIndex.value !== null && draggingColumnIndex.value !== targetIndex) {
    const newOrder = [...columnOrder.value]
    const draggedColumnKey = visibleColumnList.value[draggingColumnIndex.value].key
    const targetColumnKey = visibleColumnList.value[targetIndex].key
    
    const draggedIndex = newOrder.indexOf(draggedColumnKey)
    const targetIndexInOrder = newOrder.indexOf(targetColumnKey)
    
    newOrder.splice(draggedIndex, 1)
    const insertIndex = draggedIndex < targetIndexInOrder ? targetIndexInOrder - 1 : targetIndexInOrder
    newOrder.splice(insertIndex, 0, draggedColumnKey)
    
    columnOrder.value = newOrder
    saveColumnOrder()
  }
  
  endColumnDrag()
}

// 列配置更新
const updateVisibleColumns = (visibleColumns: Record<string, boolean>) => {
  const safeVisibleColumns = { ...visibleColumns }
  REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
    safeVisibleColumns[key] = true
  })
  
  localVisibleColumns.value = safeVisibleColumns
  saveVisibleColumns()
}

const updateDisplayMode = (mode: string) => {
  currentWidthMode.value = mode as OriginalWidthMode
  saveDisplayMode()
}

// 本地存储
const saveColumnOrder = () => {
  try {
    localStorage.setItem('repeater.original.columnOrder', JSON.stringify(columnOrder.value))
  } catch (error) {
    console.warn('保存列顺序失败:', error)
  }
}

const saveVisibleColumns = () => {
  try {
    localStorage.setItem('repeater.original.visibleColumns', JSON.stringify(localVisibleColumns.value))
  } catch (error) {
    console.warn('保存列可见性失败:', error)
  }
}

const saveDisplayMode = () => {
  try {
    localStorage.setItem('repeater.original.displayMode', currentWidthMode.value)
  } catch (error) {
    console.warn('保存显示模式失败:', error)
  }
}

const saveColumnWidths = () => {
  try {
    localStorage.setItem('repeater.original.columnWidths', JSON.stringify(localColumnWidths.value))
  } catch (error) {
    console.warn('保存列宽度失败:', error)
  }
}

// 加载配置
const loadConfiguration = () => {
  try {
    const savedOrder = localStorage.getItem('repeater.original.columnOrder')
    if (savedOrder) {
      const parsedOrder = JSON.parse(savedOrder)
      if (Array.isArray(parsedOrder) && parsedOrder.length > 0) {
        columnOrder.value = parsedOrder
      }
    }
    
    const savedVisible = localStorage.getItem('repeater.original.visibleColumns')
    if (savedVisible) {
      const parsedVisible = JSON.parse(savedVisible)
      if (typeof parsedVisible === 'object' && parsedVisible !== null) {
        localVisibleColumns.value = { ...localVisibleColumns.value, ...parsedVisible }
        REQUIRED_ORIGINAL_COLUMNS.forEach(key => {
          localVisibleColumns.value[key] = true
        })
      }
    }
    
    const savedMode = localStorage.getItem('repeater.original.displayMode')
    if (savedMode && ['minimal', 'compact', 'standard', 'extended', 'full'].includes(savedMode)) {
      currentWidthMode.value = savedMode as OriginalWidthMode
    }
    
    const savedWidths = localStorage.getItem('repeater.original.columnWidths')
    if (savedWidths) {
      const parsedWidths = JSON.parse(savedWidths)
      if (typeof parsedWidths === 'object' && parsedWidths !== null) {
        localColumnWidths.value = { ...localColumnWidths.value, ...parsedWidths }
      }
    }
  } catch (error) {
    console.warn('加载配置失败:', error)
  }
}

// 表头和列表滚动同步
const handleListScroll = () => {
  if (headerRef.value && listRef.value) {
    headerRef.value.scrollLeft = listRef.value.scrollLeft
  }
}

// 组件挂载时加载配置
onMounted(() => {
  loadConfiguration()
})
</script>

<style scoped src="./OriginalRequestList.styles.css"></style>