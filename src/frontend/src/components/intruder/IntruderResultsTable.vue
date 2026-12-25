<template>
  <div class="results-table">
    <div class="table-header-wrap">
      <div class="table-header grid-row" :style="{ gridTemplateColumns }">
        <template v-for="column in visibleColumns" :key="column.key">
          <button
            v-if="column.sortable"
            type="button"
            class="th sortable"
            :class="{ sorted: sortKey === column.sortable }"
            @click="toggleSort(column.sortable!)"
          >
            {{ column.label }}
            <span v-if="sortKey === column.sortable" class="sort-arrow">{{ sortAsc ? '▲' : '▼' }}</span>
          </button>
          <span v-else class="th" :title="column.label">{{ column.label }}</span>
        </template>
      </div>
      <button
        type="button"
        class="columns-gear"
        :class="{ active: showColumnMenu, 'has-hidden': hasHidden }"
        :title="t('intruder.results.colConfigTitle')"
        @click="showColumnMenu = !showColumnMenu"
      >
        <DdSettings size="14" />
      </button>
      <div v-if="showColumnMenu" class="column-menu" @click.stop>
        <label v-for="column in columns" :key="column.key" class="column-menu-item">
          <input
            type="checkbox"
            :checked="isVisible(column.key)"
            :disabled="!canToggle(column.key)"
            @change="toggle(column.key)"
          />
          {{ column.label }}
        </label>
      </div>
    </div>

    <GVirtualList
      ref="listRef"
      class="table-body"
      :items="sortedIndices"
      :item-key="resultKey"
    >
      <template #row="{ item: rowIndex }">
        <button
          type="button"
          class="table-row grid-row"
          :class="{
            selected: baseIndex + rowIndex === selectedAbs,
            error: !!rowAt(rowIndex).error,
            baseline: !!rowAt(rowIndex).isBaseline
          }"
          :style="{ gridTemplateColumns }"
          @click="emit('select', baseIndex + rowIndex)"
        >
          <template v-for="column in visibleColumns" :key="column.key">
            <span v-if="column.kind === 'index'" class="td">
              {{ rowAt(rowIndex).index }}<span v-if="rowAt(rowIndex).autoPause" class="auto-pause-flag" :title="t('intruder.results.autoPauseTitle')">⚑</span>
            </span>
            <span v-else-if="column.kind === 'payloads'" class="td payload-col" :title="rowAt(rowIndex).payloads.join(' / ')">
              <span v-for="(payload, i) in rowAt(rowIndex).payloads" :key="i" class="payload-chip">
                {{ payload === '' ? '∅' : payload }}
              </span>
              <span v-if="!rowAt(rowIndex).payloads.length" class="text-gray-300">{{ t('intruder.results.baseline') }}</span>
            </span>
            <span v-else-if="column.kind === 'status'" class="td" :class="statusClass(rowAt(rowIndex))">
              {{ rowAt(rowIndex).error ? '—' : rowAt(rowIndex).statusCode }}
            </span>
            <span v-else-if="column.kind === 'length'" class="td mono">{{ rowAt(rowIndex).error ? '—' : formatLength(rowAt(rowIndex).length) }}</span>
            <span v-else-if="column.kind === 'duration'" class="td mono">{{ rowAt(rowIndex).durationMs }}ms</span>
            <span v-else-if="column.kind === 'match'" class="td" :class="rowAt(rowIndex).matches[column.matchIndex!] ? 'match-yes' : 'text-gray-300'">
              {{ rowAt(rowIndex).matches[column.matchIndex!] ? '✓' : '—' }}
            </span>
            <span v-else-if="column.kind === 'hits'" class="td">
              <span v-if="rowAt(rowIndex).payloadHits?.some(Boolean)" class="match-yes">
                ✓{{ (rowAt(rowIndex).payloadHits ?? []).filter(Boolean).length }}
              </span>
              <span v-else class="text-gray-300">—</span>
            </span>
            <span v-else-if="column.kind === 'extract'" class="td extract-col mono" :title="rowAt(rowIndex).extracts[column.extractIndex!]">
              {{ rowAt(rowIndex).extracts[column.extractIndex!] || '—' }}
            </span>
            <span v-else class="td error-cell" :title="rowAt(rowIndex).error ?? ''">{{ shortError(rowAt(rowIndex).error) }}</span>
          </template>
        </button>
      </template>
      <div v-if="!indices.length" class="empty">
        <GEmpty :description="emptyText || t('intruder.results.emptyDefault')" />
      </div>
    </GVirtualList>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdSettings } from '@/components/ui/icon/ddCompatIcons'
import type { IntruderResultRow } from '@/services/api'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GVirtualList from 'dingdong-ui/components/display/GVirtualList.vue'

import { useIntruderColumns, type SortKey } from './useIntruderColumns'

const { t } = useI18n()

interface Props {
  rows: IntruderResultRow[]
  indices: number[]
  baseIndex: number
  extractNames: string[]
  matchNames: string[]
  showPayloadHits: boolean
  selectedAbs: number | null
  running: boolean
  emptyText?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  select: [abs: number]
}>()

const ROW_HEIGHT = 26

const {
  columns,
  visibleColumns,
  gridTemplateColumns,
  hasHidden,
  isVisible,
  canToggle,
  toggle
} = useIntruderColumns({
  matchNames: computed(() => props.matchNames),
  extractNames: computed(() => props.extractNames),
  showPayloadHits: computed(() => props.showPayloadHits)
})

const showColumnMenu = ref(false)

function closeColumnMenu(event: MouseEvent) {
  if (!(event.target as HTMLElement).closest('.table-header-wrap')) {
    showColumnMenu.value = false
  }
}

onMounted(() => document.addEventListener('click', closeColumnMenu))
onBeforeUnmount(() => document.removeEventListener('click', closeColumnMenu))

interface VirtualListHandle {
  scrollToBottom: () => void
  measure: () => void
  isFollowing: () => boolean
}

const listRef = ref<VirtualListHandle>()

onMounted(() => {
  listRef.value?.measure()
  if (props.running) nextTick(() => listRef.value?.scrollToBottom())
})

watch(
  () => props.indices.length,
  () => {
    if (props.running && listRef.value?.isFollowing()) nextTick(() => listRef.value?.scrollToBottom())
  }
)

const sortKey = ref<SortKey>('index')
const sortAsc = ref(true)

function toggleSort(key: SortKey) {
  if (sortKey.value === key) {
    sortAsc.value = !sortAsc.value
  } else {
    sortKey.value = key
    sortAsc.value = true
  }
}

const sortedIndices = computed(() => {
  const indices = props.indices.slice()
  if (sortKey.value === 'index') {
    indices.sort(
      (left, right) =>
        (props.rows[left].index - props.rows[right].index) * (sortAsc.value ? 1 : -1)
    )
    return indices
  }
  const key = sortKey.value
  indices.sort((left, right) => {
    const a = props.rows[left][key]
    const b = props.rows[right][key]
    return (Number(a) - Number(b)) * (sortAsc.value ? 1 : -1)
  })
  return indices
})

function resultKey(index: number): number {
  return props.baseIndex + index
}

function rowAt(index: number): IntruderResultRow {
  return props.rows[index] as IntruderResultRow
}

function statusClass(row: IntruderResultRow): string {
  if (row.error) return 'text-gray-400'
  if (row.statusCode >= 500) return 'text-red-600 font-semibold'
  if (row.statusCode >= 400) return 'text-orange-600 font-semibold'
  if (row.statusCode >= 300) return 'text-blue-600'
  return 'text-green-600'
}

function formatLength(length: number): string {
  if (length >= 1024) return `${(length / 1024).toFixed(1)}K`
  return String(length)
}

function shortError(error?: string): string {
  if (!error) return ''
  return error.length > 24 ? `${error.slice(0, 24)}…` : error
}
</script>

<style scoped>
.results-table {
  @apply flex flex-col flex-1 min-h-0 bg-white;
}

.grid-row {
  @apply grid items-center;
}

.table-header-wrap {
  @apply relative border-b border-gray-200 bg-gray-50 sticky top-0 z-10;
}

.table-header {
  @apply text-xs text-gray-500;
}

.th {
  @apply px-2 py-1 text-left font-medium whitespace-nowrap overflow-hidden text-ellipsis;
}

.th.sortable {
  @apply cursor-pointer hover:text-gray-800;
}

.th.sorted {
  @apply text-gray-800;
}

.sort-arrow {
  @apply text-[9px] ml-0.5;
}

.columns-gear {
  @apply absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400
         hover:text-gray-600 hover:bg-gray-200;
}

.columns-gear.active {
  @apply text-blue-600 bg-blue-50;
}

.columns-gear.has-hidden {
  @apply text-amber-500;
}

.column-menu {
  @apply absolute right-1 top-full mt-1 z-20 bg-white border border-gray-200 rounded shadow-lg
         flex flex-col gap-1 p-1.5 min-w-[140px] max-h-64 overflow-auto;
}

.column-menu-item {
  @apply flex items-center gap-1.5 text-xs text-gray-600 whitespace-nowrap;
}

.td {
  @apply px-2 text-xs text-gray-700 whitespace-nowrap overflow-hidden text-ellipsis;
  height: v-bind('ROW_HEIGHT + "px"');
  line-height: v-bind('ROW_HEIGHT + "px"');
}

.table-body {
  @apply flex-1 min-h-0 overflow-auto relative;
}

.spacer {
  position: relative;
}

.window {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
}

.table-row {
  @apply w-full text-left border-b border-gray-100 hover:bg-blue-50;
}

.table-row.selected {
  @apply bg-blue-100;
}

.table-row.error {
  @apply bg-red-50;
}

.table-row.baseline {
  @apply bg-purple-50 hover:bg-purple-100;
}

.payload-chip {
  @apply inline-block px-1 mr-1 rounded bg-blue-50 text-blue-700;
}

.match-yes {
  @apply text-green-600 font-semibold;
}

.auto-pause-flag {
  @apply text-amber-500 ml-0.5;
}

.error-cell {
  @apply text-red-500;
}

.mono {
  font-family: var(--font-mono);
}

.empty {
  @apply absolute inset-0 flex items-center justify-center text-xs text-gray-400 pointer-events-none;
}
</style>
