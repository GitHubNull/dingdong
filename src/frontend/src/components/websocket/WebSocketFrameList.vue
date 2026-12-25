<template>
  <div class="ws-frame-list">
    <div class="table-toolbar">
      <div class="toolbar-group">
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.frameDirection.value"
          :options="directionOptions"
          @update:model-value="onDirectionChange"
        />
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.frameFrameType.value"
          :options="typeOptions"
          @update:model-value="onTypeChange"
        />
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.reset')"
          :aria-label="t('request.wsTable.reset')"
          @click="resetFilters"
        >
          <template #icon><DdFilterOff size="14" /></template>
        </GButton>
      </div>
      <div class="toolbar-group">
        <span class="count-text">
          <template v-if="wsStore.frameTotal.value === 0">{{ t('request.wsTable.frames', { count: 0 }) }}</template>
          <template v-else>
            {{ rangeStart }}-{{ rangeEnd }} / {{ t('request.wsTable.framesTotal', { count: wsStore.frameTotal.value }) }}
          </template>
        </span>
      </div>
    </div>

    <div class="table-scroll">
      <table class="frame-grid">
        <thead>
          <tr>
            <th class="col-id sortable" :aria-sort="ariaSort('id')" @click="toggleSort('id')">
              <span class="th-content">#<component :is="sortIcon('id')" size="11" :class="sortIconClass('id')" /></span>
            </th>
            <th class="col-direction sortable" :aria-sort="ariaSort('direction')" @click="toggleSort('direction')">
              <span class="th-content">{{ t('request.wsTable.colDirection') }}<component :is="sortIcon('direction')" size="11" :class="sortIconClass('direction')" /></span>
            </th>
            <th class="col-type sortable" :aria-sort="ariaSort('type')" @click="toggleSort('type')">
              <span class="th-content">{{ t('request.wsTable.colType') }}<component :is="sortIcon('type')" size="11" :class="sortIconClass('type')" /></span>
            </th>
            <th class="col-size sortable" :aria-sort="ariaSort('size')" @click="toggleSort('size')">
              <span class="th-content">{{ t('request.wsTable.colSize') }}<component :is="sortIcon('size')" size="11" :class="sortIconClass('size')" /></span>
            </th>
            <th class="col-time sortable" :aria-sort="ariaSort('timestamp')" @click="toggleSort('timestamp')">
              <span class="th-content">{{ t('request.wsTable.colTime') }}<component :is="sortIcon('timestamp')" size="11" :class="sortIconClass('timestamp')" /></span>
            </th>
            <th class="col-flags sortable" :aria-sort="ariaSort('flags')" @click="toggleSort('flags')">
              <span class="th-content">{{ t('request.wsTable.colFlags') }}<component :is="sortIcon('flags')" size="11" :class="sortIconClass('flags')" /></span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in wsStore.frames.value"
            :key="row.id"
            class="frame-row"
            :class="{ selected: selectedId === row.id, dropped: row.isDropped }"
            @click="selectMessage(row)"
          >
            <td class="col-id">{{ row.id }}</td>
            <td class="col-direction">
              <span :class="row.direction === 'outgoing' ? 'dir-out' : 'dir-in'">
                {{ row.direction === 'outgoing' ? t('request.wsTable.dirOutgoing') : t('request.wsTable.dirIncoming') }}
              </span>
            </td>
            <td class="col-type"><span class="type-chip" :class="`type-${row.type}`">{{ row.type.toUpperCase() }}</span></td>
            <td class="col-size">{{ formatSize(row.size) }}</td>
            <td class="col-time">{{ formatTime(row.timestamp) }}</td>
            <td class="col-flags">
              <span v-if="row.isModified" class="flag modified" :title="t('request.wsTable.flagModifiedTitle')">{{ t('request.wsTable.flagModified') }}</span>
              <span v-if="row.isDropped" class="flag dropped" :title="t('request.wsTable.flagDroppedTitle')">{{ t('request.wsTable.flagDropped') }}</span>
              <span v-if="row.isIntercepted" class="flag intercepted" :title="t('request.wsTable.flagInterceptedTitle')">{{ t('request.wsTable.flagIntercepted') }}</span>
              <span v-if="row.truncated" class="flag truncated" :title="t('request.wsTable.flagTruncatedTitle')">{{ t('request.wsTable.flagTruncated') }}</span>
            </td>
          </tr>
          <tr v-if="wsStore.frames.value.length === 0">
            <td colspan="6">
              <div class="py-6">
                <GEmpty size="small" :description="emptyDescription" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="wsStore.selectedSessionId.value !== null" class="table-footer">
      <div class="footer-left">
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.framePageSize.value"
          :options="pageSizeOptions"
          @update:model-value="onPageSizeChange"
        />
      </div>
      <div class="footer-right">
        <GButton
          variant="secondary"
          size="sm"
          :disabled="wsStore.framePage.value === 0"
          @click="goPage(-1)"
        >
          {{ t('request.wsTable.prevPage') }}
        </GButton>
        <span class="page-text">{{ t('request.wsTable.pageInfo', { current: wsStore.framePage.value + 1, total: totalPages }) }}</span>
        <GButton
          variant="secondary"
          size="sm"
          :disabled="wsStore.framePage.value >= totalPages - 1"
          @click="goPage(1)"
        >
          {{ t('request.wsTable.nextPage') }}
        </GButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDateTimeMs } from '@/stores/datetimeFormat'
import { computed } from 'vue'
import {
  DdFilterOff,
  DdSort,
  DdSortAsc,
  DdSortDesc
} from '@/components/ui/icon/ddCompatIcons'
import type { WebSocketMessage } from '@/services/api'
import { wsStore } from '@/stores/websocket'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { nextWsSort } from './wsSort'

const { t } = useI18n()

const sortField = wsStore.frameSort
const sortOrder = wsStore.frameSortOrder

const toggleSort = (field: string) => {
  const next = nextWsSort({ field: sortField.value, order: sortOrder.value }, field)
  void wsStore.setFrameSort(next.field, next.order)
}

const sortIcon = (field: string) => {
  if (sortField.value !== field || !sortOrder.value) return DdSort
  return sortOrder.value === 'asc' ? DdSortAsc : DdSortDesc
}

const sortIconClass = (field: string): string =>
  sortField.value === field && sortOrder.value ? 'text-blue-500' : 'text-gray-300'

const ariaSort = (field: string): 'ascending' | 'descending' | 'none' => {
  if (sortField.value !== field || !sortOrder.value) return 'none'
  return sortOrder.value === 'asc' ? 'ascending' : 'descending'
}

const selectedId = computed(() => wsStore.selectedMessage.value?.id ?? null)
const totalPages = computed(() =>
  Math.max(1, Math.ceil(wsStore.frameTotal.value / wsStore.framePageSize.value))
)
const rangeStart = computed(() =>
  wsStore.frameTotal.value === 0 ? 0 : wsStore.framePage.value * wsStore.framePageSize.value + 1
)
const rangeEnd = computed(() =>
  Math.min(
    (wsStore.framePage.value + 1) * wsStore.framePageSize.value,
    wsStore.frameTotal.value
  )
)

const directionOptions = computed(() => [
  { value: '', label: t('request.wsTable.allDirections') },
  { value: 'c2s', label: t('request.wsTable.dirC2s') },
  { value: 's2c', label: t('request.wsTable.dirS2c') }
])
const typeOptions = computed(() => [
  { value: '', label: t('request.wsTable.allTypes') },
  { value: 'text', label: 'TEXT' },
  { value: 'binary', label: 'BINARY' },
  { value: 'ping', label: 'PING' },
  { value: 'pong', label: 'PONG' },
  { value: 'close', label: 'CLOSE' }
])
const pageSizeOptions = [50, 100, 200, 500].map(n => ({
  value: n,
  label: t('request.wsTable.pageSize', { n })
}))

const emptyDescription = computed(() => {
  if (wsStore.selectedSessionId.value === null) return t('request.wsFrames.emptyNoSession')
  if (wsStore.frameLoading.value) return t('request.wsTable.loading')
  if (wsStore.frameDirection.value || wsStore.frameFrameType.value) {
    return t('request.wsFrames.emptyFiltered')
  }
  return t('request.wsFrames.emptySession')
})

const onDirectionChange = (value: string | number) => {
  void wsStore.setFrameFilters({ direction: String(value) })
}

const onTypeChange = (value: string | number) => {
  void wsStore.setFrameFilters({ frameType: String(value) })
}

const onPageSizeChange = (value: string | number) => {
  void wsStore.setFramePageSize(Number(value))
}

const resetFilters = () => {
  void wsStore.setFrameFilters({ direction: '', frameType: '' })
}

const selectMessage = (row: WebSocketMessage) => {
  void wsStore.selectMessage(row)
}

const goPage = (delta: number) => {
  void wsStore.setFramePage(wsStore.framePage.value + delta)
}

const formatSize = (size: number): string => `${size} B`

const formatTime = (timestamp: string): string => {
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? '' : formatDateTimeMs(date)
}
</script>

<style scoped>
.ws-frame-list {
  @apply h-full flex flex-col bg-white min-w-0;
}

.table-toolbar {
  @apply flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2 py-1.5 border-b border-gray-200 bg-gray-50 flex-shrink-0;
}

.toolbar-group {
  @apply flex flex-wrap items-center gap-1.5 min-w-0;
}

.toolbar-group:first-child {
  flex: 1 1 auto;
}

.toolbar-group:last-child {
  flex: 0 0 auto;
  margin-left: auto;
}

.count-text {
  @apply text-xs text-gray-500 whitespace-nowrap;
}

.table-scroll {
  @apply flex-1 overflow-auto min-h-0;
}

.frame-grid {
  @apply w-full text-xs border-collapse;
}

.frame-grid thead th {
  @apply sticky top-0 z-10 bg-gray-100 text-left font-medium text-gray-600 px-2 py-1 border-b border-gray-200 whitespace-nowrap;
}

.frame-grid thead th.sortable {
  @apply cursor-pointer select-none;
}

.frame-grid thead th.sortable:hover {
  @apply bg-gray-200;
}

.th-content {
  @apply inline-flex items-center gap-1;
}

.frame-row {
  @apply cursor-pointer border-b border-gray-100 hover:bg-blue-50;
}

.frame-row.selected {
  @apply bg-blue-100;
}

.frame-row.dropped {
  @apply opacity-60;
}

.frame-grid td {
  @apply px-2 py-1 whitespace-nowrap;
}

.col-id {
  @apply w-14 text-gray-500 tabular-nums;
}

.col-direction {
  @apply w-20;
}

.col-type {
  @apply w-20;
}

.col-size {
  @apply w-16 text-gray-600 tabular-nums;
}

.col-time {
  @apply w-40 text-gray-600;
}

.col-flags {
  @apply w-20;
}

.dir-out {
  @apply text-blue-600;
}

.dir-in {
  @apply text-green-600;
}

.type-chip {
  @apply px-1 rounded text-[10px] font-medium;
}

.type-text {
  @apply bg-sky-100 text-sky-700;
}

.type-binary {
  @apply bg-violet-100 text-violet-700;
}

.type-ping,
.type-pong {
  @apply bg-gray-100 text-gray-600;
}

.type-close {
  @apply bg-red-100 text-red-600;
}

.flag {
  @apply inline-block px-1 mr-0.5 rounded text-[10px];
}

.flag.modified {
  @apply bg-amber-100 text-amber-700;
}

.flag.dropped {
  @apply bg-red-100 text-red-600;
}

.flag.intercepted {
  @apply bg-purple-100 text-purple-700;
}

.flag.truncated {
  @apply bg-gray-200 text-gray-600;
}

.table-footer {
  @apply flex items-center justify-between px-2 py-1.5 border-t border-gray-200 bg-gray-50 flex-shrink-0;
}

.footer-left,
.footer-right {
  @apply flex items-center gap-2;
}

.page-text {
  @apply text-xs text-gray-600 whitespace-nowrap;
}
</style>
