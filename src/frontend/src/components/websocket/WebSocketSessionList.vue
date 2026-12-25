<template>
  <div class="ws-session-list">
    <div class="table-toolbar">
      <div class="toolbar-group">
        <GInput
          v-model="searchInput"
          size="sm"
          class="flex-1 min-w-[130px] max-w-64"
          :placeholder="t('request.wsTable.searchPlaceholder')"
        />
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.reset')"
          :aria-label="t('request.wsTable.reset')"
          :disabled="!searchInput"
          @click="searchInput = ''"
        >
          <template #icon><DdFilterOff size="14" /></template>
        </GButton>
      </div>
      <div class="toolbar-group">
        <span class="count-text">{{ t('request.wsSessions.count', { count: filteredSessions.length }) }}</span>
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.refreshTitle')"
          :aria-label="t('request.wsTable.refreshTitle')"
          @click="refresh"
        >
          <template #icon><DdRefresh size="14" /></template>
        </GButton>
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.clearTitle')"
          :aria-label="t('request.wsTable.clearTitle')"
          class="!text-red-500 hover:!bg-red-50"
          @click="clearHistory"
        >
          <template #icon><DdDelete size="14" /></template>
        </GButton>
      </div>
    </div>

    <div class="table-scroll">
      <table class="session-grid">
        <thead>
          <tr>
            <th class="col-id sortable" :aria-sort="ariaSort('id')" @click="toggleSort('id')">
              <span class="th-content">#<component :is="sortIcon('id')" size="11" :class="sortIconClass('id')" /></span>
            </th>
            <th class="col-url sortable" :aria-sort="ariaSort('url')" @click="toggleSort('url')">
              <span class="th-content">URL<component :is="sortIcon('url')" size="11" :class="sortIconClass('url')" /></span>
            </th>
            <th class="col-status sortable" :aria-sort="ariaSort('status')" @click="toggleSort('status')">
              <span class="th-content">{{ t('request.wsSessions.colStatus') }}<component :is="sortIcon('status')" size="11" :class="sortIconClass('status')" /></span>
            </th>
            <th class="col-frames sortable" :title="t('request.wsSessions.colFramesTitle')" :aria-sort="ariaSort('frames')" @click="toggleSort('frames')">
              <span class="th-content">{{ t('request.wsSessions.colFrames') }}<component :is="sortIcon('frames')" size="11" :class="sortIconClass('frames')" /></span>
            </th>
            <th class="col-time sortable" :aria-sort="ariaSort('startedAt')" @click="toggleSort('startedAt')">
              <span class="th-content">{{ t('request.wsSessions.colStartedAt') }}<component :is="sortIcon('startedAt')" size="11" :class="sortIconClass('startedAt')" /></span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="session in sortedSessions"
            :key="session.id"
            class="session-row"
            :class="{ selected: session.id === wsStore.selectedSessionId.value }"
            @click="selectSession(session.id)"
          >
            <td class="col-id">{{ session.id }}</td>
            <td class="col-url" :title="session.url">{{ session.url }}</td>
            <td class="col-status">
              <span class="status-chip" :class="`status-${session.status}`" :title="statusTitle(session)">
                {{ statusLabel(session.status) }}
              </span>
            </td>
            <td class="col-frames">{{ session.frameCountC2s }} / {{ session.frameCountS2c }}</td>
            <td class="col-time" :title="session.startedAt">{{ formatTime(session.startedAt) }}</td>
          </tr>
          <tr v-if="sortedSessions.length === 0">
            <td colspan="5">
              <div class="py-6">
                <GEmpty size="small" :description="emptyDescription" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDateTime } from '@/stores/datetimeFormat'
import { useI18n } from 'vue-i18n'
import {
  DdDelete,
  DdFilterOff,
  DdRefresh,
  DdSort,
  DdSortAsc,
  DdSortDesc
} from '@/components/ui/icon/ddCompatIcons'
import type { WsSession, WsSessionStatus } from '@/services/api'
import { wsStore } from '@/stores/websocket'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import {
  WS_SESSION_SORT_FIELDS,
  WS_SESSION_SORT_STORAGE_KEY,
  nextWsSort,
  readWsSort,
  sortWsSessions,
  writeWsSort,
  type WsSortState
} from './wsSort'

const { t } = useI18n()
const searchInput = ref('')
const sortState = ref<WsSortState>(
  readWsSort(WS_SESSION_SORT_STORAGE_KEY, WS_SESSION_SORT_FIELDS)
)

const filteredSessions = computed(() => {
  const keyword = searchInput.value.trim().toLowerCase()
  if (!keyword) return wsStore.sessions.value
  return wsStore.sessions.value.filter(session =>
    session.url.toLowerCase().includes(keyword) ||
    session.host.toLowerCase().includes(keyword) ||
    session.path.toLowerCase().includes(keyword)
  )
})
const sortedSessions = computed(() => sortWsSessions(filteredSessions.value, sortState.value))

const toggleSort = (field: string) => {
  sortState.value = nextWsSort(sortState.value, field)
  writeWsSort(WS_SESSION_SORT_STORAGE_KEY, sortState.value)
}

const sortIcon = (field: string) => {
  if (sortState.value.field !== field || !sortState.value.order) return DdSort
  return sortState.value.order === 'asc' ? DdSortAsc : DdSortDesc
}

const sortIconClass = (field: string): string =>
  sortState.value.field === field && sortState.value.order ? 'text-blue-500' : 'text-gray-300'

const ariaSort = (field: string): 'ascending' | 'descending' | 'none' => {
  if (sortState.value.field !== field || !sortState.value.order) return 'none'
  return sortState.value.order === 'asc' ? 'ascending' : 'descending'
}

const statusLabel = (status: WsSessionStatus): string => {
  if (status === 'open') return t('request.wsSessions.statusOpen')
  if (status === 'error') return t('request.wsSessions.statusError')
  return t('request.wsSessions.statusClosed')
}

const statusTitle = (session: WsSession): string => {
  const parts = [statusLabel(session.status)]
  if (session.closeCode !== undefined) parts.push(`close ${session.closeCode}`)
  if (session.closeReason) parts.push(session.closeReason)
  return parts.join(' · ')
}

const formatTime = (value: string): string => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDateTime(date)
}

const emptyDescription = computed(() => {
  if (wsStore.sessionsLoading.value) return t('request.wsTable.loading')
  if (searchInput.value.trim()) return t('request.wsSessions.emptyFiltered')
  return t('request.wsSessions.empty')
})

const selectSession = (id: number) => {
  void wsStore.selectSession(id)
}

const refresh = () => {
  void wsStore.refresh()
}

const clearHistory = () => {
  if (!window.confirm(t('request.wsTable.confirmClear'))) return
  void wsStore.clearHistory()
}
</script>

<style scoped>
.ws-session-list {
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

.session-grid {
  @apply w-full text-xs border-collapse;
}

.session-grid thead th {
  @apply sticky top-0 z-10 bg-gray-100 text-left font-medium text-gray-600 px-2 py-1 border-b border-gray-200 whitespace-nowrap;
}

.session-grid thead th.sortable {
  @apply cursor-pointer select-none;
}

.session-grid thead th.sortable:hover {
  @apply bg-gray-200;
}

.th-content {
  @apply inline-flex items-center gap-1;
}

.session-row {
  @apply cursor-pointer border-b border-gray-100 hover:bg-blue-50;
}

.session-row.selected {
  @apply bg-blue-100;
}

.session-grid td {
  @apply px-2 py-1 whitespace-nowrap;
}

.col-id {
  @apply w-12 text-gray-500 tabular-nums;
}

.col-url {
  @apply max-w-0 w-1/2 overflow-hidden text-ellipsis;
}

.col-status {
  @apply w-16;
}

.col-frames {
  @apply w-20 text-gray-600 tabular-nums;
}

.col-time {
  @apply w-36 text-gray-600;
}

.status-chip {
  @apply inline-block px-1 rounded text-[10px] font-medium;
}

.status-open {
  @apply bg-green-100 text-green-700;
}

.status-closed {
  @apply bg-gray-100 text-gray-600;
}

.status-error {
  @apply bg-red-100 text-red-600;
}
</style>
