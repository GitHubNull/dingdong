<template>
  <div class="original-request-list">
    <!-- 过滤器区域 - 复用代理拦截页面的过滤器 -->
    <FilterComponent
      v-show="!filtersCollapsed"
      compact
      :config="filterConfig"
      :model-value="filters"
      @update:model-value="updateFilters"
    />

    <!-- 请求列表 -->
    <div class="request-list-container">
      <!-- 提示信息和配置按钮 -->
      <div class="drag-hint">
        <div class="hint-content">
          <DdInfo size="14" />
          <span>{{ t('repeater.origList.selected', { count: selectedIds.size }) }}</span>
        </div>
        <div class="action-buttons">
          <button
            class="delete-btn"
            @click="handleDeleteSelected"
            :disabled="selectedIds.size === 0"
            :title="t('repeater.origList.deleteSelectedTitle')"
          >
            <DdDelete size="14" />
            <span>{{ t('repeater.origList.deleteSelected') }}</span>
          </button>
          <button
            class="icon-btn"
            :title="t('repeater.origList.deleteCurrentTitle')"
            :aria-label="t('repeater.origList.deleteCurrentTitle')"
            @click="emit('deleteCurrent')"
          >
            <DdDelete size="14" />
          </button>
          <button
            class="icon-btn"
            :title="filtersCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
            :aria-label="filtersCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
            @click="emit('toggleFilters')"
          >
            <DdChevronDown v-if="filtersCollapsed" size="14" />
            <DdChevronUp v-else size="14" />
          </button>
          <button class="config-btn" @click="showColumnConfig = true" :title="t('repeater.origList.columnConfigTitle')">
            <DdSettings size="14" />
            <span>{{ t('repeater.origList.columnConfig') }}</span>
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
          class="header-cell"
          :class="[
            column.className,
            {
              'sortable': column.sortable,
              'dragging': draggingColumnIndex === index,
              'drop-target': dropTargetIndex === index && dropTargetIndex !== draggingColumnIndex
            }
          ]"
          :style="{ width: column.width + 'px' }"
          :title="headerTitle(column.key)"
          :aria-sort="column.sortable ? ariaSort(column.key) : undefined"
          draggable="true"
          @click="column.sortable ? handleSort(column.key) : null"
          @dragstart="startColumnDrag(index, $event)"
          @dragend="handleColumnDragEnd"
          @dragover="handleColumnDragOver($event)"
          @dragenter="handleColumnDragEnter(index)"
          @drop="handleColumnDrop(index, $event)"
        >
          <div class="header-content">
            <div class="drag-handle">
              <DdDrag size="14" />
            </div>
            <span class="header-text">{{ headerLabel(column) }}</span>
            <component v-if="column.sortable" :is="getSortIcon(column.key)" size="12" class="sort-icon" />
          </div>
          <div class="column-resizer" @mousedown="startColumnResize(column.key, $event)"></div>
        </div>
      </div>
      
      <div class="list-body" ref="listRef" @scroll="handleListScroll">
        <div
          v-for="request in sortedRequests"
          :key="request.id"
          class="request-row"
          :class="{ 'selected': isSelected(String(request.id)) }"
          :data-request-id="String(request.id)"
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
            <span v-if="column.key === 'displayIndex'">{{ displayIndexFor(request) }}</span>
            <span v-else-if="column.key === 'dataSequence'">{{ request.sequence_number || displayIndexFor(request) }}</span>
            <span v-else-if="column.key === 'method'" class="method-badge" :class="getMethodClass(request.method)">
              {{ request.method }}
            </span>
            <span v-else-if="column.key === 'host'">{{ request.host }}</span>
            <span v-else-if="column.key === 'path'">{{ requestTarget(request) }}</span>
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
    <div v-if="sortedRequests.length === 0" class="flex h-full flex-1 items-center justify-center">
      <GEmpty>
        <template #description>
          <p>{{ t('repeater.origList.empty') }}</p>
          <p class="empty-hint">{{ t('repeater.origList.emptyHint') }}</p>
        </template>
      </GEmpty>
    </div>
    
    <!-- 列配置模态框 -->
    <RepeaterColumnConfigModal
      :show="showColumnConfig"
      list-type="original"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      :current-display-mode="currentWidthMode"
      :columns="localizedColumns"
      :required-columns="REQUIRED_ORIGINAL_COLUMNS"
      :mode-descriptions="localizedModeDescriptions"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
      @update:display-mode="updateDisplayMode"
      @reset-columns="resetColumnConfiguration"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, ref, watch } from 'vue'

const { t } = useI18n()

const SHORT_HEADER_KEY_BY_COLUMN: Record<string, string> = {
  displayIndex: 'repeater.origColsShort.displayIndex',
  dataSequence: 'repeater.origColsShort.dataSequence'
}
const headerLabel = (column: { key: string; label: string }): string => {
  const shortKey = SHORT_HEADER_KEY_BY_COLUMN[column.key]
  return shortKey ? t(shortKey) : column.label
}
const headerTitle = (columnKey: string): string | undefined => (
  columnKey in SHORT_HEADER_KEY_BY_COLUMN ? t(`repeater.origCols.${columnKey}`) : undefined
)

const localizedColumns = computed(() =>
  ORIGINAL_REQUEST_COLUMNS.map(col => ({ ...col, label: t(`repeater.origCols.${col.key}`) }))
)

const localizedModeDescriptions = computed<Record<string, { label: string; description: string }>>(() =>
  Object.fromEntries(
    (Object.keys(ORIGINAL_WIDTH_MODE_DESCRIPTIONS) as Array<keyof typeof ORIGINAL_WIDTH_MODE_DESCRIPTIONS>).map(mode => [
      mode,
      {
        label: t(`repeater.widthModes.${mode}.label`),
        description: t(`repeater.widthModes.${mode}.description`)
      }
    ])
  )
)
import { DdChevronDown, DdChevronUp, DdDelete, DdDrag, DdInfo, DdSettings } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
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
import { filterRepeaterRequests, useRepeaterListFilters } from './composables/useRepeaterListFilters'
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
import { requestTarget } from '@/utils/requestTarget'
import { sortRepeaterTargets } from '@/utils/repeaterEntryId'

// Refs for scroll synchronization
const headerRef = ref<HTMLElement>()
const listRef = ref<HTMLElement>()

// Props
const props = withDefaults(defineProps<{
  requests: RequestItem[]
  selectedId: string | number | null
  filtersCollapsed?: boolean
  focusId?: string | null
}>(), {
  filtersCollapsed: false,
  focusId: null
})

// Emits
const emit = defineEmits<{
  select: [request: RequestItem]
  multiSelect: [requestIds: string[]]
  deleteSelected: [requestIds: (string | number)[]]
  deleteCurrent: []
  toggleFilters: []
}>()

const { filterConfig, filters, updateFilters } = useRepeaterListFilters('repeaterOriginal')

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
  updateDisplayMode,
  resetColumnConfiguration
} = useOriginalRequestColumns()

const displayIndexMap = computed(() => {
  const map = new Map<string, number>()
  // 显示序号按条目创建时间（发送到重放时刻）稳定编号，不依赖持久化数组顺序或当前排序
  sortRepeaterTargets(props.requests).forEach((request, index) => {
    map.set(String(request.id), index + 1)
  })
  return map
})
const displayIndexFor = (request: RequestItem): number =>
  displayIndexMap.value.get(String(request.id)) ?? 0

const sourceRequests = computed(() => filterRepeaterRequests(props.requests, filters))
const sortableColumns = computed(() =>
  visibleColumnList.value.filter(column => column.sortable).map(column => column.key)
)
const { sortConfig, sortedRequests, updateSort, getSortIcon } = useOriginalRequestSorting(sourceRequests, {
  sortableColumns,
  getDisplayIndex: displayIndexFor
})

const ariaSort = (column: string): 'ascending' | 'descending' | 'none' => {
  if (sortConfig.value.field !== column || !sortConfig.value.order) return 'none'
  return sortConfig.value.order === 'asc' ? 'ascending' : 'descending'
}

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
  onMultiSelect: (requestIds) => emit('multiSelect', requestIds),
  onDeleteSelected: (requestIds) => emit('deleteSelected', requestIds)
})

let suppressSortClick = false
const handleColumnDragEnd = () => {
  endColumnDrag()
  suppressSortClick = true
  setTimeout(() => { suppressSortClick = false }, 0)
}

const handleSort = (column: string) => {
  if (!suppressSortClick && draggingColumnIndex.value === null) {
    updateSort(column)
  }
}

// 表头和列表滚动同步
const handleListScroll = () => {
  if (headerRef.value && listRef.value) {
    headerRef.value.scrollLeft = listRef.value.scrollLeft
  }
}

// 自动跳转定位：滚动到目标条目使其可见（immediate 覆盖挂载前已定位的场景）
watch(() => props.focusId, async (id) => {
  if (!id) return
  await nextTick()
  listRef.value
    ?.querySelector(`[data-request-id="${CSS.escape(id)}"]`)
    ?.scrollIntoView({ block: 'nearest' })
}, { immediate: true })
</script>

<style scoped src="./OriginalRequestList.styles.css"></style>
