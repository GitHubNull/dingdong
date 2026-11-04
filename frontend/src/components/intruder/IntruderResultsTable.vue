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
        title="列显示配置"
        @click="showColumnMenu = !showColumnMenu"
      >
        <RiSettings3Line size="14" />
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

    <div ref="bodyRef" class="table-body" @scroll="onScroll">
      <div class="spacer" :style="{ height: totalHeight + 'px' }">
        <div class="window" :style="{ transform: `translateY(${offsetY}px)` }">
          <button
            v-for="row in visibleRows"
            :key="row.index"
            type="button"
            class="table-row grid-row"
            :class="{ selected: row.index === selectedIndex, error: !!row.error, baseline: !!row.isBaseline }"
            :style="{ gridTemplateColumns }"
            @click="emit('select', row)"
          >
            <template v-for="column in visibleColumns" :key="column.key">
              <span v-if="column.kind === 'index'" class="td">
                {{ row.index }}<span v-if="row.autoPause" class="auto-pause-flag" title="此行触发自动暂停">⚑</span>
              </span>
              <span v-else-if="column.kind === 'payloads'" class="td payload-col" :title="row.payloads.join(' / ')">
                <span v-for="(payload, i) in row.payloads" :key="i" class="payload-chip">
                  {{ payload === '' ? '∅' : payload }}
                </span>
                <span v-if="!row.payloads.length" class="text-gray-300">基线</span>
              </span>
              <span v-else-if="column.kind === 'status'" class="td" :class="statusClass(row)">
                {{ row.error ? '—' : row.statusCode }}
              </span>
              <span v-else-if="column.kind === 'length'" class="td mono">{{ row.error ? '—' : formatLength(row.length) }}</span>
              <span v-else-if="column.kind === 'duration'" class="td mono">{{ row.durationMs }}ms</span>
              <span v-else-if="column.kind === 'match'" class="td" :class="row.matches[column.matchIndex!] ? 'match-yes' : 'text-gray-300'">
                {{ row.matches[column.matchIndex!] ? '✓' : '—' }}
              </span>
              <span v-else-if="column.kind === 'hits'" class="td">
                <span v-if="row.payloadHits?.some(Boolean)" class="match-yes">
                  ✓{{ row.payloadHits.filter(Boolean).length }}
                </span>
                <span v-else class="text-gray-300">—</span>
              </span>
              <span v-else-if="column.kind === 'extract'" class="td extract-col mono" :title="row.extracts[column.extractIndex!]">
                {{ row.extracts[column.extractIndex!] || '—' }}
              </span>
              <span v-else class="td error-cell" :title="row.error ?? ''">{{ shortError(row.error) }}</span>
            </template>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RiSettings3Line } from '@remixicon/vue'

import type { IntruderResultRow } from '@/services/api'

import { useVirtualRows } from './useVirtualRows'
import { useIntruderColumns, type SortKey } from './useIntruderColumns'

interface Props {
  results: IntruderResultRow[]
  extractNames: string[]
  matchNames: string[]
  showPayloadHits: boolean
  selectedIndex: number | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  select: [row: IntruderResultRow]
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

const bodyRef = ref<HTMLElement>()
const { startIndex, endIndex, totalHeight, offsetY, onScroll } = useVirtualRows(
  computed(() => props.results.length),
  bodyRef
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

const visibleRows = computed(() => {
  const sorted = props.results.slice()
  if (sortKey.value !== 'index') {
    const key = sortKey.value
    sorted.sort((a, b) => (a[key] - b[key]) * (sortAsc.value ? 1 : -1))
  } else if (!sortAsc.value) {
    sorted.reverse()
  }
  return sorted.slice(startIndex.value, endIndex.value)
})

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
  @apply px-2 py-1.5 text-left font-medium whitespace-nowrap overflow-hidden text-ellipsis;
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
  @apply flex-1 min-h-0 overflow-auto;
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
  font-family: 'JetBrains Mono', Consolas, monospace;
}
</style>
