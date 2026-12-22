<template>
  <div class="hammer-results">
    <div class="results-toolbar">
      <GSearchInput
        v-model="filter"
        :placeholder="t('hammer.table.filterPlaceholder')"
        size="sm"
        class="filter-field"
      />
      <span class="row-chip">{{ hammerStore.rows.value.length }}</span>
      <div class="toolbar-actions">
        <GButton variant="action" size="sm" :disabled="exporting || !rows.length" @click="exportHtml">
          <template #icon><DdDownload size="14" /></template>
          {{ t('hammer.panel.exportHtml') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting || !rows.length" @click="exportMd">
          <template #icon><DdDownload size="14" /></template>
          {{ t('hammer.panel.exportMd') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="!hasExtras" @click="showExtras = true">
          <template #icon><DdFlag size="14" /></template>
          {{ t('hammer.table.issueTitle') }} ({{ hammerStore.issues.value.length }})
        </GButton>
      </div>
    </div>

    <div v-if="!rows.length" class="results-empty">
      <GEmpty size="small" :description="t('hammer.table.empty')" />
    </div>

    <template v-else>
      <div class="results-header results-grid">
        <button
          v-for="column in columns"
          :key="column.key"
          type="button"
          class="header-cell"
          @click="toggleSort(column.key)"
        >
          {{ column.label }}
          <span v-if="sortKey === column.key" class="sort-mark">{{ sortDir === 'asc' ? '▲' : '▼' }}</span>
        </button>
      </div>

      <GVirtualList ref="listRef" class="results-body" :items="rows" :item-key="'id'" :row-height="26">
        <template #row="{ item }">
          <button
            type="button"
            class="results-row results-grid"
            :class="markColorClass(item.markColor)"
            @click="openDetail(item)"
            @contextmenu.prevent="openRowMenu($event, item)"
          >
            <span class="cell mono">{{ item.id }}</span>
            <span class="cell mono">{{ item.vu }}</span>
            <span class="cell mono" :class="statusClass(item.statusCode)">{{ item.statusCode }}</span>
            <span class="cell mono">{{ item.length }}</span>
            <span class="cell mono">{{ item.durationMs }}</span>
            <span class="cell mono text-gray-500">{{ item.requestTime }}</span>
            <span class="cell mono text-gray-500">{{ item.responseTime }}</span>
            <span class="cell note" :title="item.markNote || item.note">
              {{ item.markNote || item.note }}
            </span>
          </button>
        </template>
      </GVirtualList>
    </template>

    <GModal v-model="detailOpen" :title="t('hammer.table.detailTitle')" size="large">
      <div v-if="detailRow" class="detail-body">
        <section class="detail-section">
          <h4 class="detail-heading">{{ t('hammer.table.request') }}</h4>
          <pre class="detail-pre">{{ detailRow.request }}</pre>
        </section>
        <section class="detail-section">
          <h4 class="detail-heading">{{ t('hammer.table.response') }}</h4>
          <pre class="detail-pre">{{ detailRow.response || detailRow.note }}</pre>
        </section>
      </div>
    </GModal>

    <GModal v-model="showExtras" :title="t('hammer.table.issueTitle')" size="medium">
      <div class="extras-body">
        <GEmpty v-if="!hammerStore.issues.value.length" size="small" :description="t('hammer.table.issuesEmpty')" />
        <ul v-else class="issue-list">
          <li v-for="(issue, index) in hammerStore.issues.value" :key="index" class="issue-item">
            <span class="issue-badge" :class="markColorClass(issue.markColor)">{{ issue.issueType }}</span>
            <span class="issue-note">{{ issue.markNote }}</span>
          </li>
        </ul>
        <h4 class="detail-heading">{{ t('hammer.table.logTitle') }}</h4>
        <GEmpty v-if="!hammerStore.logs.value.length" size="small" :description="t('hammer.table.logsEmpty')" />
        <pre v-else class="detail-pre logs-pre">{{ hammerStore.logs.value.join('\n') }}</pre>
      </div>
    </GModal>

    <RowContextMenu
      :open="rowMenu.open.value"
      :items="menuItems"
      :x="rowMenu.x.value"
      :y="rowMenu.y.value"
      @close="rowMenu.close"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDownload, DdFlag } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import GVirtualList from 'dingdong-ui/components/display/GVirtualList.vue'
import RowContextMenu from '@/components/common/RowContextMenu.vue'
import { useRowContextMenu, type RowMenuItem } from '@/components/common/useRowContextMenu'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { HammerResultRow } from '@/services/api'
import { useToast } from '@/composables/useToast'
import { hammerStore, type HammerSortKey } from '@/stores/hammer'
import { comparerStore } from '@/stores/comparer'

import { buildHtmlReport, buildMarkdownReport, markColorClass } from './hammerExport'

const { t } = useI18n()
const { success, error: toastError } = useToast()

type SortKey = HammerSortKey

const columns: Array<{ key: SortKey; label: string }> = [
  { key: 'id', label: t('hammer.table.id') },
  { key: 'vu', label: t('hammer.table.vu') },
  { key: 'statusCode', label: t('hammer.table.status') },
  { key: 'length', label: t('hammer.table.length') },
  { key: 'durationMs', label: t('hammer.table.duration') },
  { key: 'requestTime', label: t('hammer.table.requestTime') },
  { key: 'responseTime', label: t('hammer.table.responseTime') },
  { key: 'note', label: t('hammer.table.note') }
]

const filter = hammerStore.filter
const sortKey = hammerStore.sortKey
const sortDir = hammerStore.sortDir
const detailOpen = hammerStore.detailOpen
const showExtras = hammerStore.showExtras
const detailRow = computed<HammerResultRow | null>(() => {
  if (!detailOpen.value || hammerStore.detailRowId.value === null) return null
  return hammerStore.rows.value.find((row) => row.id === hammerStore.detailRowId.value) ?? null
})
const exporting = ref(false)
interface VirtualListHandle {
  scrollToBottom: () => void
  measure: () => void
  isFollowing: () => boolean
}

const listRef = ref<VirtualListHandle>()

const hasExtras = computed(
  () => hammerStore.issues.value.length > 0 || hammerStore.logs.value.length > 0
)

const rows = computed<HammerResultRow[]>(() => {
  const source = hammerStore.rows.value
  const query = filter.value.trim().toLowerCase()
  const filtered = query
    ? source.filter((row) =>
        `${row.markNote || row.note} ${row.statusCode} ${row.vu}`.toLowerCase().includes(query)
      )
    : source
  const key = sortKey.value
  const direction = sortDir.value === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => compareRows(a, b, key) * direction)
})

function compareRows(a: HammerResultRow, b: HammerResultRow, key: SortKey): number {
  if (key === 'note') {
    return (a.markNote || a.note).localeCompare(b.markNote || b.note)
  }
  if (key === 'requestTime' || key === 'responseTime') {
    return a[key].localeCompare(b[key])
  }
  return a[key] - b[key]
}

function toggleSort(key: SortKey): void {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortDir.value = 'asc'
  }
}

function statusClass(status: number): string {
  if (status >= 500) return 'text-red-600'
  if (status >= 400) return 'text-orange-600'
  if (status >= 200 && status < 300) return 'text-emerald-600'
  return 'text-gray-500'
}

function openDetail(row: HammerResultRow): void {
  hammerStore.detailRowId.value = row.id
  detailOpen.value = true
}

const rowMenu = useRowContextMenu()
const menuRow = ref<HammerResultRow | null>(null)
const menuItems = computed<RowMenuItem[]>(() => {
  if (!menuRow.value) return []
  const row = menuRow.value
  const label = `#${row.id}`
  return [
    {
      label: t('comparer.send.requestLeft'),
      onClick: () => comparerStore.sendToComparer(row.request, { side: 'left', label })
    },
    {
      label: t('comparer.send.requestRight'),
      onClick: () => comparerStore.sendToComparer(row.request, { side: 'right', label })
    },
    {
      label: t('comparer.send.responseLeft'),
      disabled: !row.response,
      onClick: () => comparerStore.sendToComparer(row.response, { side: 'left', label })
    },
    {
      label: t('comparer.send.responseRight'),
      disabled: !row.response,
      onClick: () => comparerStore.sendToComparer(row.response, { side: 'right', label })
    }
  ]
})

function openRowMenu(event: MouseEvent, row: HammerResultRow): void {
  menuRow.value = row
  rowMenu.show(event)
}

watch(
  () => hammerStore.rows.value.length,
  () => {
    if (!listRef.value?.isFollowing?.()) return
    void nextTick(() => listRef.value?.scrollToBottom())
  }
)

async function exportHtml(): Promise<void> {
  await saveExport('dingdong-hammer-report.html', buildHtmlReport(hammerStore.rows.value), [
    { name: 'HTML', extensions: ['html'] }
  ])
}

async function exportMd(): Promise<void> {
  await saveExport('dingdong-hammer-report.md', buildMarkdownReport(hammerStore.rows.value), [
    { name: 'Markdown', extensions: ['md'] }
  ])
}

async function saveExport(
  defaultPath: string,
  content: string,
  filters: Array<{ name: string; extensions: string[] }>
): Promise<void> {
  exporting.value = true
  try {
    const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(content), {
      defaultPath,
      filters
    })
    if (path) success(t('hammer.panel.exported', { path }))
  } catch (cause) {
    toastError(t('hammer.panel.exportFailed', { msg: messageOf(cause) }))
  } finally {
    exporting.value = false
  }
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.hammer-results {
  @apply flex h-full min-h-0 flex-col;
}

.results-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-1.5;
}

.filter-field {
  @apply w-64 max-w-full;
}

.row-chip {
  @apply rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}

.toolbar-actions {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.results-empty {
  @apply flex flex-1 items-center justify-center px-4 text-xs text-gray-400;
}

.results-grid {
  display: grid;
  grid-template-columns: 64px 48px 72px 80px 88px 104px 104px minmax(0, 1fr);
}

.results-header {
  @apply shrink-0 border-b border-gray-200 bg-gray-50;
}

.header-cell {
  @apply truncate px-2 py-1.5 text-left text-[11px] font-semibold text-gray-600 hover:text-gray-900;
}

.sort-mark {
  @apply ml-0.5 text-[9px] text-blue-600;
}

.results-body {
  @apply min-h-0 flex-1;
}

.results-row {
  @apply h-[26px] w-full items-center border-b border-gray-100 text-left hover:bg-blue-50/60;
}

.results-row.bg-red-100,
.results-row.bg-orange-100,
.results-row.bg-yellow-100,
.results-row.bg-green-100,
.results-row.bg-blue-100,
.results-row.bg-purple-100,
.results-row.bg-gray-100 {
  @apply hover:brightness-95;
}

.cell {
  @apply truncate px-2 text-xs text-gray-700;
}

.cell.mono {
  @apply font-mono;
}

.cell.note {
  @apply text-gray-500;
}

.detail-body {
  @apply flex max-h-[60vh] flex-col gap-3 overflow-auto;
}

.detail-section {
  @apply min-h-0;
}

.detail-heading {
  @apply mb-1 text-xs font-semibold text-gray-600;
}

.detail-pre {
  @apply max-h-64 overflow-auto rounded bg-gray-50 p-2 font-mono text-[11px] leading-4 text-gray-700;
}

.extras-body {
  @apply flex max-h-[60vh] flex-col gap-2 overflow-auto;
}

.issue-list {
  @apply flex flex-col gap-1;
}

.issue-item {
  @apply flex items-center gap-2;
}

.issue-badge {
  @apply shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] text-gray-700;
}

.issue-note {
  @apply truncate text-xs text-gray-600;
}

.logs-pre {
  @apply max-h-40;
}
</style>
