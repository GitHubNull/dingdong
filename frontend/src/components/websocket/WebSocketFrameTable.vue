<template>
  <div class="ws-frame-table">
    <div class="table-toolbar">
      <div class="toolbar-group">
        <input
          v-model="searchInput"
          class="table-input"
          type="text"
          placeholder="搜索 URL / 主机…"
        />
        <select
          class="table-select"
          :value="wsStore.feedDirection.value"
          @change="onDirectionChange"
        >
          <option value="">全部方向</option>
          <option value="c2s">发送 →</option>
          <option value="s2c">接收 ←</option>
        </select>
        <select
          class="table-select"
          :value="wsStore.feedFrameType.value"
          @change="onTypeChange"
        >
          <option value="">全部类型</option>
          <option value="text">TEXT</option>
          <option value="binary">BINARY</option>
          <option value="ping">PING</option>
          <option value="pong">PONG</option>
          <option value="close">CLOSE</option>
        </select>
        <select
          class="table-select session-filter"
          :value="wsStore.feedSessionId.value ?? ''"
          @change="onSessionChange"
        >
          <option value="">全部会话</option>
          <option v-for="session in wsStore.sessions.value" :key="session.id" :value="session.id" :title="session.url">
            #{{ session.id }} · {{ session.host }}
          </option>
        </select>
        <button class="tool-btn" title="重置过滤" @click="resetFilters">
          <RiFilterOffLine size="14" />
        </button>
      </div>
      <div class="toolbar-group">
        <span class="count-text">
          <template v-if="wsStore.feedTotal.value === 0">0 帧</template>
          <template v-else>
            {{ rangeStart }}-{{ rangeEnd }} / 共 {{ wsStore.feedTotal.value }} 帧
          </template>
        </span>
        <button class="tool-btn" title="刷新" @click="refreshFeed">
          <RiRefreshLine size="14" />
        </button>
        <button class="tool-btn danger" title="清空 WebSocket 历史" @click="clearHistory">
          <RiDeleteBinLine size="14" />
        </button>
      </div>
    </div>

    <div class="table-scroll">
      <table class="frame-grid">
        <thead>
          <tr>
            <th class="col-id">#</th>
            <th class="col-url">URL</th>
            <th class="col-direction">方向</th>
            <th class="col-type">类型</th>
            <th class="col-session">会话</th>
            <th class="col-size">长度</th>
            <th class="col-time">时间</th>
            <th class="col-port">端口</th>
            <th class="col-tls">TLS</th>
            <th class="col-flags">标记</th>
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
                {{ row.direction === 'outgoing' ? '→ 发送' : '← 接收' }}
              </span>
            </td>
            <td class="col-type"><span class="type-chip" :class="`type-${row.type}`">{{ row.type.toUpperCase() }}</span></td>
            <td class="col-session">#{{ row.sessionId }}</td>
            <td class="col-size">{{ formatSize(row.size) }}</td>
            <td class="col-time">{{ formatTime(row.timestamp) }}</td>
            <td class="col-port">{{ row.listenPort ?? '-' }}</td>
            <td class="col-tls">{{ row.isTls ? 'TLS' : '-' }}</td>
            <td class="col-flags">
              <span v-if="row.isModified" class="flag modified" title="已修改">改</span>
              <span v-if="row.isDropped" class="flag dropped" title="已丢弃">弃</span>
              <span v-if="row.isIntercepted" class="flag intercepted" title="曾拦截">拦</span>
              <span v-if="row.truncated" class="flag truncated" title="已截断">截</span>
            </td>
          </tr>
          <tr v-if="wsStore.feedRows.value.length === 0">
            <td colspan="10" class="empty-cell">
              {{ wsStore.feedLoading.value ? '加载中…' : '暂无 WebSocket 消息帧' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="table-footer">
      <div class="footer-left">
        <select
          class="table-select"
          :value="wsStore.feedPageSize.value"
          @change="onPageSizeChange"
        >
          <option :value="50">50 条/页</option>
          <option :value="100">100 条/页</option>
          <option :value="200">200 条/页</option>
          <option :value="500">500 条/页</option>
        </select>
      </div>
      <div class="footer-right">
        <button class="tool-btn" :disabled="wsStore.feedPage.value === 0" @click="goPage(-1)">
          上一页
        </button>
        <span class="page-text">第 {{ wsStore.feedPage.value + 1 }} / {{ totalPages }} 页</span>
        <button
          class="tool-btn"
          :disabled="wsStore.feedPage.value >= totalPages - 1"
          @click="goPage(1)"
        >
          下一页
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  RiDeleteBinLine,
  RiFilterOffLine,
  RiRefreshLine
} from '@remixicon/vue'
import type { WsFrameFeedRow } from '@/services/api'
import { wsStore } from '@/stores/websocket'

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

const onDirectionChange = (event: Event) => {
  void wsStore.setFeedFilters({ direction: (event.target as HTMLSelectElement).value })
}

const onTypeChange = (event: Event) => {
  void wsStore.setFeedFilters({ frameType: (event.target as HTMLSelectElement).value })
}

const onSessionChange = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  void wsStore.setFeedFilters({ sessionId: value ? Number(value) : null })
}

const onPageSizeChange = (event: Event) => {
  void wsStore.setFeedPageSize(Number((event.target as HTMLSelectElement).value))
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
  if (!window.confirm('确定清空全部 WebSocket 历史（会话与消息帧）？')) return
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

.table-input {
  @apply px-2 py-1 text-xs border border-gray-300 rounded bg-white focus:outline-none focus:border-blue-400;
  flex: 1 1 150px;
  min-width: 130px;
  max-width: 16rem;
}

.table-select {
  @apply px-1.5 py-1 text-xs border border-gray-300 rounded bg-white focus:outline-none focus:border-blue-400;
  min-width: 0;
  max-width: 7.5rem;
}

.session-filter {
  flex: 1 1 160px;
  max-width: 14rem;
}

.tool-btn {
  @apply inline-flex items-center px-2 py-1 text-xs text-gray-600 border border-gray-300 rounded bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed;
  flex-shrink: 0;
}

.tool-btn.danger {
  @apply text-red-500 hover:bg-red-50;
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

.empty-cell {
  @apply text-center text-gray-400 py-8;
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
