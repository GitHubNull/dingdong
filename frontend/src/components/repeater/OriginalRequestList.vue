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
import { computed, ref } from 'vue'
import { RiInformationLine, RiDeleteBinLine, RiSettingsLine, RiDraggable, RiInboxLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import FilterComponent from '../common/FilterComponent.vue'
import {
  ORIGINAL_REQUEST_COLUMNS,
  REQUIRED_ORIGINAL_COLUMNS,
  ORIGINAL_WIDTH_MODE_DESCRIPTIONS
} from './config/originalRequestColumns'
import RepeaterColumnConfigModal from './config/RepeaterColumnConfigModal.vue'
import { useOriginalRequestColumns } from './composables/useOriginalRequestColumns'
import { useOriginalRequestSorting } from './composables/useOriginalRequestSorting'
import { useOriginalRequestFilters } from './composables/useOriginalRequestFilters'
import { useOriginalRequestSelection } from './composables/useOriginalRequestSelection'
import {
  formatBytes,
  formatTime,
  getCellTooltip,
  getDisplayUrl,
  getFieldValue,
  getMethodClass,
  getStatusClass
} from './composables/originalRequestFormatters'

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

const { filterConfig, filters, updateFilters, emitFilterChange } = useOriginalRequestFilters((filter) => {
  emit('filterChange', filter)
})

const {
  showColumnConfig,
  currentWidthMode,
  localVisibleColumns,
  columnOrder,
  visibleColumnList,
  draggingColumnIndex,
  dropTargetIndex,
  startColumnResize,
  startColumnDrag,
  endColumnDrag,
  handleColumnDragOver,
  handleColumnDragEnter,
  handleColumnDrop,
  updateVisibleColumns,
  updateDisplayMode
} = useOriginalRequestColumns()

const sourceRequests = computed(() => props.requests)
const { sortConfig, sortedRequests, updateSort, getSortIcon } = useOriginalRequestSorting(sourceRequests)

const {
  selectedIds,
  selectAllState,
  isIndeterminate,
  isSelected,
  handleSelectAll,
  handleRowSelect,
  handleRowClick,
  handleDeleteSelected
} = useOriginalRequestSelection({
  requests: sortedRequests,
  onSelect: (request) => emit('select', request),
  onMultiSelect: (requests) => emit('multiSelect', requests),
  onDeleteSelected: (requestIds) => emit('deleteSelected', requestIds)
})

// 排序处理
const handleSort = (column: string) => {
  console.log('排序请求:', column, '拖拽状态:', draggingColumnIndex.value)

  // 确保不是在拖拽状态下
  if (draggingColumnIndex.value === null) {
    updateSort(column)

    console.log('排序配置更新:', sortConfig.value)
  } else {
    console.log('由于拖拽状态，排序被阻止')
  }
}

// 表头和列表滚动同步
const handleListScroll = () => {
  if (headerRef.value && listRef.value) {
    headerRef.value.scrollLeft = listRef.value.scrollLeft
  }
}
</script>

<style scoped src="./OriginalRequestList.styles.css"></style>
