<template>
  <div class="ws-frame-table">
    <div class="table-toolbar">
      <div class="toolbar-group">
        <GInput
          v-model="searchInput"
          size="sm"
          class="flex-1 min-w-[130px] max-w-64"
          :placeholder="t('request.wsTable.searchPlaceholder')"
        />
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.feedDirection.value"
          :options="directionOptions"
          @update:model-value="onDirectionChange"
        />
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.feedFrameType.value"
          :options="typeOptions"
          @update:model-value="onTypeChange"
        />
        <GSelect
          size="small"
          class="w-40 max-w-56"
          :model-value="wsStore.feedSessionId.value ?? ''"
          :options="sessionOptions"
          @update:model-value="onSessionChange"
        />
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.reset')"
          :aria-label="t('request.wsTable.reset')"
          @click="resetFilters"
        >
          <template #icon><RiFilterOffLine size="14" /></template>
        </GButton>
      </div>
      <div class="toolbar-group">
        <span class="count-text">
          <template v-if="wsStore.feedTotal.value === 0">{{ t('request.wsTable.frames', { count: 0 }) }}</template>
          <template v-else>
            {{ rangeStart }}-{{ rangeEnd }} / {{ t('request.wsTable.framesTotal', { count: wsStore.feedTotal.value }) }}
          </template>
        </span>
        <GButton
          variant="icon"
          size="sm"
          icon-only
          :title="t('request.wsTable.refreshTitle')"
          :aria-label="t('request.wsTable.refreshTitle')"
          @click="refreshFeed"
        >
          <template #icon><RiRefreshLine size="14" /></template>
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
          <template #icon><RiDeleteBinLine size="14" /></template>
        </GButton>
      </div>
    </div>

    <div class="table-scroll">
      <table class="frame-grid">
        <thead>
          <tr>
            <th class="col-id">#</th>
            <th class="col-url">URL</th>
            <th class="col-direction">{{ t('request.wsTable.colDirection') }}</th>
            <th class="col-type">{{ t('request.wsTable.colType') }}</th>
            <th class="col-session">{{ t('request.wsTable.colSession') }}</th>
            <th class="col-size">{{ t('request.wsTable.colSize') }}</th>
            <th class="col-time">{{ t('request.wsTable.colTime') }}</th>
            <th class="col-port">{{ t('request.wsTable.colPort') }}</th>
            <th class="col-tls">TLS</th>
            <th class="col-flags">{{ t('request.wsTable.colFlags') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in wsStore.feedRows.value"
            :key="row.id"
            class="frame-row"
            :class="{ selected: selectedId === row.id, dropped: row.isDropped }"
            @click="emit('select', row)"
          >
            <td class="col-id">{{ row.id }}</td>
            <td class="col-url" :title="row.url">{{ row.url }}</td>
            <td class="col-direction">
              <span :class="row.direction === 'outgoing' ? 'dir-out' : 'dir-in'">
                {{ row.direction === 'outgoing' ? t('request.wsTable.dirOutgoing') : t('request.wsTable.dirIncoming') }}
              </span>
            </td>
            <td class="col-type"><span class="type-chip" :class="`type-${row.type}`">{{ row.type.toUpperCase() }}</span></td>
            <td class="col-session">#{{ row.sessionId }}</td>
            <td class="col-size">{{ formatSize(row.size) }}</td>
            <td class="col-time">{{ formatTime(row.timestamp) }}</td>
            <td class="col-port">{{ row.listenPort ?? '-' }}</td>
            <td class="col-tls">{{ row.isTls ? 'TLS' : '-' }}</td>
            <td class="col-flags">
              <span v-if="row.isModified" class="flag modified" :title="t('request.wsTable.flagModifiedTitle')">{{ t('request.wsTable.flagModified') }}</span>
              <span v-if="row.isDropped" class="flag dropped" :title="t('request.wsTable.flagDroppedTitle')">{{ t('request.wsTable.flagDropped') }}</span>
              <span v-if="row.isIntercepted" class="flag intercepted" :title="t('request.wsTable.flagInterceptedTitle')">{{ t('request.wsTable.flagIntercepted') }}</span>
              <span v-if="row.truncated" class="flag truncated" :title="t('request.wsTable.flagTruncatedTitle')">{{ t('request.wsTable.flagTruncated') }}</span>
            </td>
          </tr>
          <tr v-if="wsStore.feedRows.value.length === 0">
            <td colspan="10">
              <div class="py-8">
                <GEmpty
                  size="small"
                  :description="wsStore.feedLoading.value ? t('request.wsTable.loading') : t('request.wsTable.empty')"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <div class="footer-left">
        <GSelect
          size="small"
          class="w-24"
          :model-value="wsStore.feedPageSize.value"
          :options="pageSizeOptions"
          @update:model-value="onPageSizeChange"
        />
      </div>
      <div class="footer-right">
        <GButton
          variant="secondary"
          size="sm"
          :disabled="wsStore.feedPage.value === 0"
          @click="goPage(-1)"
        >
          {{ t('request.wsTable.prevPage') }}
        </GButton>
        <span class="page-text">{{ t('request.wsTable.pageInfo', { current: wsStore.feedPage.value + 1, total: totalPages }) }}</span>
        <GButton
          variant="secondary"
          size="sm"
          :disabled="wsStore.feedPage.value >= totalPages - 1"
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
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  RiDeleteBinLine,
  RiFilterOffLine,
  RiRefreshLine
} from '@remixicon/vue'
import type { WsFrameFeedRow } from '@/services/api'
import { wsStore } from '@/stores/websocket'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'

const { t } = useI18n()

const emit = defineEmits<{
  select: [row: WsFrameFeedRow]
}>()

const searchInput = ref(wsStore.feedSearch.value)
const selectedId = computed(() => wsStore.selectedMessage.value?.id ?? null)
const totalPages = computed(() =>
  Math.max(1, Math.ceil(wsStore.feedTotal.value / wsStore.feedPageSize.value))
)
const rangeStart = computed(() =>
  wsStore.feedTotal.value === 0 ? 0 : wsStore.feedPage.value * wsStore.feedPageSize.value + 1
)
const rangeEnd = computed(() =>
  Math.min(
    (wsStore.feedPage.value + 1) * wsStore.feedPageSize.value,
    wsStore.feedTotal.value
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
const sessionOptions = computed(() => [
  { value: '', label: t('request.wsTable.allSessions') },
  ...wsStore.sessions.value.map(session => ({
    value: session.id,
    label: `#${session.id} · ${session.host}`
  }))
])
const pageSizeOptions = [50, 100, 200, 500].map(n => ({
  value: n,
  label: t('request.wsTable.pageSize', { n })
}))

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchInput, (value) => {
  if (searchTimer !== null) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
    void wsStore.setFeedFilters({ search: value })
  }, 300)
})

onBeforeUnmount(() => {
  if (searchTimer !== null) clearTimeout(searchTimer)
})

const onDirectionChange = (value: string | number) => {
  void wsStore.setFeedFilters({ direction: String(value) })
}

const onTypeChange = (value: string | number) => {
  void wsStore.setFeedFilters({ frameType: String(value) })
}

const onSessionChange = (value: string | number) => {
  void wsStore.setFeedFilters({ sessionId: value === '' ? null : Number(value) })
}

const onPageSizeChange = (value: string | number) => {
  void wsStore.setFeedPageSize(Number(value))
}

const resetFilters = () => {
  searchInput.value = ''
  if (searchTimer !== null) clearTimeout(searchTimer)
  void wsStore.setFeedFilters({ direction: '', frameType: '', sessionId: null, search: '' })
}

const refreshFeed = () => {
  void wsStore.refresh()
}

const clearHistory = () => {
  if (!window.confirm(t('request.wsTable.confirmClear'))) return
  void wsStore.clearHistory()
}

const goPage = (delta: number) => {
  void wsStore.setFeedPage(wsStore.feedPage.value + delta)
}

const formatSize = (size: number): string => `${size} B`

const formatTime = (timestamp: string): string => {
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}
</script>

<style scoped>
.ws-frame-table {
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
  flex-shrink: 0;
}

@media (max-width: 860px) {
  .toolbar-group:first-child {
    flex-basis: 100%;
  }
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

.col-id { @apply w-14 text-gray-500 tabular-nums; }
.col-url { @apply max-w-0 w-1/3 overflow-hidden text-ellipsis; }
.col-direction { @apply w-16; }
.col-type { @apply w-20; }
.col-session { @apply w-14 text-gray-500 tabular-nums; }
.col-size { @apply w-16 text-gray-600 tabular-nums; }
.col-time { @apply w-40 text-gray-600; }
.col-port { @apply w-14 text-gray-600 tabular-nums; }
.col-tls { @apply w-12 text-gray-500; }
.col-flags { @apply w-20; }

.dir-out { @apply text-blue-600; }
.dir-in { @apply text-green-600; }

.type-chip {
  @apply px-1 rounded text-[10px] font-medium;
}

.type-text { @apply bg-sky-100 text-sky-700; }
.type-binary { @apply bg-violet-100 text-violet-700; }
.type-ping { @apply bg-gray-100 text-gray-600; }
.type-pong { @apply bg-gray-100 text-gray-600; }
.type-close { @apply bg-red-100 text-red-600; }

.flag {
  @apply inline-block px-1 mr-0.5 rounded text-[10px];
}

.flag.modified { @apply bg-amber-100 text-amber-700; }
.flag.dropped { @apply bg-red-100 text-red-600; }
.flag.intercepted { @apply bg-purple-100 text-purple-700; }
.flag.truncated { @apply bg-gray-200 text-gray-600; }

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
