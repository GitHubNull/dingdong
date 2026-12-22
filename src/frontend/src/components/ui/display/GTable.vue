<template>
  <div :class="['g-table-wrapper', { 'g-table-wrapper--fill': fillHeight }]">
    <!-- Table Header Controls -->
    <div v-if="showHeader && (title || $slots.title || $slots.actions)" class="g-table__header">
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
    <div
      :class="['g-table__container', {
        'g-table__container--fill': fillHeight,
        'g-table__container--empty': !sortedData || sortedData.length === 0
      }]"
      :style="{ maxHeight: fillHeight ? 'none' : props.maxHeight, overflow: 'auto', width: '100%' }"
    >
      <table v-if="safeColumns.length > 0" :class="tableClasses" :style="tableStyle">
        <!-- Table Head -->
        <thead class="g-table__head">
          <tr>
            <!-- Row Number Column -->
            <th v-if="showRowNumber" class="g-table__cell g-table__cell--row-number">
              #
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
              :class="['g-table__cell', 'g-table__cell--header', getHeaderCellClass(column, sortKey), getDragClass(index)]"
              :style="{ width: (column?.width || '100px'), cursor: column?.sortable ? 'pointer' : 'default' }"
              :data-column="column?.key"
              :data-index="index"
              :draggable="props.columnDraggable"
              @click="handleHeaderClick(column)"
              @dragstart="handleDragStart($event, index, column?.key)"
              @dragover="handleDragOver($event, index)"
              @dragenter="handleDragEnter($event)"
              @dragleave="handleDragLeave($event)"
              @drop="handleDrop($event, index)"
              @dragend="handleDragEnd"
            >
              <div class="g-table__header-content">
                <span class="min-w-0 truncate" :title="column?.title || 'Unknown'">{{ column?.title || 'Unknown' }}</span>
                <DdSort v-if="column?.sortable && (!sortKey || sortKey !== column?.key)" size="12" class="shrink-0 text-gray-300" />
                <DdSortAsc v-else-if="column?.sortable && sortKey === column?.key && sortOrder === 'asc'" size="12" class="shrink-0 text-blue-500" />
                <DdSortDesc v-else-if="column?.sortable && sortKey === column?.key && sortOrder === 'desc'" size="12" class="shrink-0 text-blue-500" />
              </div>
              
              <!-- Column Resize Handle -->
              <div 
                v-if="showResizeHandle"
                class="g-table__resize-handle"
                @mousedown.prevent.stop="startResize($event, column?.key || '')"
                @click.prevent.stop
                @dblclick.prevent.stop
                :title="t('ui.table.resizeColumn')"
              ></div>
            </th>
          </tr>
        </thead>

        <!-- Table Body -->
        <tbody class="g-table__body">
          <tr
            v-for="row in rowModels"
            :key="row.key"
            :class="['g-table__row', 'hover:bg-gray-50 cursor-pointer', { 'g-table__row--active': row.active }, row.colorClass]"
            :style="row.style"
            @click="handleRowClick(row.record, row.index, $event)"
            @dblclick="handleRowDblclick(row.record, row.index, $event)"
            @contextmenu.prevent="handleRowRightClick(row.record, row.index, $event)"
          >
            <!-- Row Number Cell -->
            <td v-if="showRowNumber" class="g-table__cell g-table__cell--row-number">
              {{ (props.rowNumberStart || 1) + row.index }}
            </td>
            
            <!-- Selection Cell -->
            <td v-if="rowSelection" class="g-table__cell g-table__cell--selection">
              <input 
                type="checkbox" 
                :checked="selectedRowKeys.includes(row.key)"
                @change="handleRowSelection(row.record, row.index, $event)"
              />
            </td>

            <!-- Data Cells -->
            <td
              v-for="column in safeColumns"
              :key="column?.key || 'col'"
              :class="['g-table__cell', getCellClass(row.record, column)]"
            >
              <slot
                v-if="row.record && typeof row.record === 'object'"
                :name="`cell-${column?.key || 'default'}`"
                :record="row.record"
                :value="getColumnValue(row.record, column)"
                :index="row.index"
              >
                {{ getColumnValue(row.record, column) }}
              </slot>
              <span v-else>-</span>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Empty State -->
      <div v-if="!sortedData || sortedData.length === 0" class="g-table__empty">
        <slot name="empty">
          <div class="g-table__empty-inner">
            <GEmpty>
              <template #description>
                <p class="g-table__empty-title">{{ emptyText || t('ui.table.empty') }}</p>
                <p v-if="emptyHint" class="g-table__empty-hint">{{ emptyHint }}</p>
              </template>
            </GEmpty>
          </div>
        </slot>
      </div>
    </div>

    <!-- Table Footer -->
    <div v-if="pagination || $slots.footer" class="g-table__footer">
      <div class="g-table__info">
        <slot name="footer">
          <span v-if="rowSelection" class="text-sm text-gray-500">
            {{ t('ui.table.selected', { count: 0 }) }}
          </span>
        </slot>
      </div>
      
      <div v-if="pagination" class="g-table__pagination">
        <span class="text-sm text-gray-500">
          {{ t('ui.table.total', { count: sortedData.length }) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { DdSort, DdSortAsc, DdSortDesc } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import type { TableColumn } from '../types'
export type { TableColumn } from '../types'
import { useGTableColumns } from './composables/useGTableColumns'
import { useGTableSort } from './composables/useGTableSort'
import { useGTableSelection } from './composables/useGTableSelection'
import { useGTableResize } from './composables/useGTableResize'
import { useGTableColumnDrag } from './composables/useGTableColumnDrag'
import { useGTableRowColor } from './composables/useGTableRowColor'

const { t } = useI18n()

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
  maxHeight?: string
  fillHeight?: boolean
  tableLayout?: 'auto' | 'fixed'
  /** 空态标题（默认 ui.table.empty） */
  emptyText?: string
  /** 空态提示（可选第二行说明） */
  emptyHint?: string
  /** 当前选中行（持久高亮，匹配 rowKey） */
  activeRowKey?: string | number | null
}

const props = withDefaults(defineProps<Props>(), {
  maxHeight: '50vh',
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
  showBorder: true,
  fillHeight: false,
  tableLayout: 'auto',
  activeRowKey: null
})

const tableStyle = computed(() => {
  if (props.tableLayout === 'fixed') {
    return { width: '100%', minWidth: '100%', tableLayout: 'fixed' as const }
  }
  return { width: 'auto', minWidth: 'max-content', tableLayout: 'auto' as const }
})

const emit = defineEmits<{
  'row-click': [record: any, index: number, event?: MouseEvent]
  'row-dblclick': [record: any, index: number]
  'row-right-click': [record: any, index: number, event: MouseEvent]
  'selection-change': [selectedRowKeys: (string | number)[], selectedRows: any[]]
  'select-all': [checked: boolean]
  'sort-change': [sortKey: string, sortOrder: 'asc' | 'desc' | null]
  'column-resize': [columnKey: string, width: number]
  'column-reorder': [newColumnOrder: string[]]
}>()

const {
  currentColumnWidths,
  safeColumns,
  safeData,
  tableClasses,
  getRowKey,
  getColumnValue,
  getCellClass,
  getHeaderCellClass
} = useGTableColumns(props)

const { sortKey, sortOrder, sortedData, handleHeaderClick } = useGTableSort(
  safeData,
  safeColumns,
  getColumnValue,
  (key, order) => emit('sort-change', key, order)
)

const { selectedRowKeys, allSelected, indeterminate, handleRowSelection, handleSelectAll } = useGTableSelection(
  props,
  getRowKey,
  (keys, rows) => emit('selection-change', keys, rows)
)

const { startResize } = useGTableResize(
  safeColumns,
  currentColumnWidths,
  (key, width) => emit('column-resize', key, width)
)

const {
  getDragClass,
  handleDragStart,
  handleDragOver,
  handleDragEnter,
  handleDragLeave,
  handleDrop,
  handleDragEnd
} = useGTableColumnDrag(() => props.columnDraggable, safeColumns, order => emit('column-reorder', order))

const { getRowColorClass, getRowColorStyle } = useGTableRowColor()

const rowClickGuardSelector = 'input, button, a, [contenteditable="true"]'

const EMPTY_ROW_STYLE: Record<string, string> = {}

const getRowStyle = (record: any, active: boolean): Record<string, string> => {
  const colorStyle = getRowColorStyle(record)
  if (Object.keys(colorStyle).length === 0) return EMPTY_ROW_STYLE
  if (!active) return colorStyle
  // 选中行隐藏自定义背景，但保留左侧色条
  const { backgroundColor: _backgroundColor, ...rest } = colorStyle
  return rest
}

interface GTableRowModel {
  record: any
  index: number
  key: string
  active: boolean
  colorClass: string
  style: Record<string, string>
}

// 每行只计算一次 key / 高亮 / 颜色，模板不再重复调用 getRowKey、getRowColorClass 等
const rowModels = computed<GTableRowModel[]>(() => {
  const activeKey = props.activeRowKey
  const hasActiveKey = activeKey !== null && activeKey !== undefined && activeKey !== ''
  return sortedData.value.map((record, index) => {
    const key = getRowKey(record, index)
    const active = hasActiveKey && key === String(activeKey)
    return {
      record,
      index,
      key,
      active,
      colorClass: getRowColorClass(record),
      style: getRowStyle(record, active)
    }
  })
})

// 行点击事件处理：交互控件上的点击不触发行级动作
const handleRowClick = (record: any, index: number, event?: MouseEvent) => {
  if (!record) return
  const target = event?.target as HTMLElement | null
  if (target?.closest(rowClickGuardSelector)) return
  emit('row-click', record, index, event)
}

// 行双击事件处理：交互控件上的双击不触发行级动作
const handleRowDblclick = (record: any, index: number, event: MouseEvent) => {
  if (!record) return
  const target = event.target as HTMLElement | null
  if (target?.closest(rowClickGuardSelector)) return
  emit('row-dblclick', record, index)
}

// 行右键点击事件处理
const handleRowRightClick = (record: any, index: number, event: MouseEvent) => {
  if (!record) return
  emit('row-right-click', record, index, event)
}
</script>

<style scoped src="./GTable.styles.css"></style>
