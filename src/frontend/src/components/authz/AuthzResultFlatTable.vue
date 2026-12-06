<!--
  越权记录扁平表：对标 repeaterManger 主页左下重放历史。
  跨运行按时间倒序；点行右侧加载该次请求/响应；底部统计栏。
-->
<template>
  <div class="flat-table">
    <div class="table-toolbar">
      <span class="toolbar-title">{{ t('authz.test.recordsTitle') }}</span>
      <span class="toolbar-count">{{ rows.length }}</span>
      <button
        type="button"
        class="collapse-toggle"
        :title="filterCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        :aria-label="filterCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        @click="filterCollapsed = !filterCollapsed"
      >
        <RiArrowDownSLine v-if="filterCollapsed" size="12" />
        <RiArrowUpSLine v-else size="12" />
      </button>
      <button
        v-if="filterTargetId !== null"
        class="filter-chip"
        :title="t('authz.test.showAll')"
        @click="showAll"
      >
        #{{ filterTargetId }} ×
      </button>
    </div>
    <div v-show="!filterCollapsed" class="table-filter">
      <span class="filter-label">{{ t('authz.test.search') }}</span>
      <input
        v-model="query"
        class="filter-input"
        type="text"
        @keyup.esc="query = ''"
      />
      <GButton variant="secondary" size="xs" :disabled="!query" @click="query = ''">
        {{ t('authz.test.clear') }}
      </GButton>
      <GButton
        variant="secondary"
        size="xs"
        :disabled="rows.length === 0"
        @click="askClear = true"
      >
        {{ t('authz.test.clearRecords') }}
      </GButton>
    </div>

    <div class="table-body">
      <div v-if="rows.length === 0" class="empty-area">
        <GEmpty :description="t('authz.test.emptyResults')" />
      </div>
      <table v-else class="data-table">
        <thead>
          <tr>
            <th class="col-time">{{ t('authz.test.colTime') }}</th>
            <th>{{ t('authz.test.colSession') }}</th>
            <th class="col-method">{{ t('authz.test.colMethod') }}</th>
            <th>{{ t('authz.test.colDomain') }}</th>
            <th>{{ t('authz.test.colPath') }}</th>
            <th class="col-num">{{ t('authz.test.colStatus') }}</th>
            <th class="col-num">{{ t('authz.test.colLength') }}</th>
            <th class="col-num">{{ t('authz.test.colDuration') }}</th>
            <th class="col-judgment">{{ t('authz.test.colJudgment') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="data-row"
            :class="[{ active: selectedId === row.id }, `row-${row.judgment}`]"
            :style="rowStyle(row)"
            @click="select(row.id)"
          >
            <td class="col-time">{{ formatTime(row.createdAt) }}</td>
            <td class="ellipsis" :title="row.sessionName">
              {{ row.sessionName }}<span v-if="row.isBaseline" class="badge">B</span>
            </td>
            <td class="col-method">{{ row.method }}</td>
            <td class="ellipsis" :title="row.url">{{ domainOf(row.url) }}</td>
            <td class="ellipsis" :title="row.url">{{ pathOf(row.url) }}</td>
            <td class="col-num">{{ row.statusCode || '-' }}</td>
            <td class="col-num">{{ row.responseLen }}</td>
            <td class="col-num">{{ row.durationMs }}ms</td>
            <td class="col-judgment">
              <span class="judgment-chip" :class="`judgment-${row.judgment}`">
                {{ t(`authz.result.${row.judgment}`) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="stats-bar">
      {{ t('authz.test.stats', stats) }}
    </div>

    <GConfirm
      :model-value="askClear"
      :title="t('authz.test.clearRecords')"
      :content="t('authz.test.clearRecordsConfirm')"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="askClear = false"
      @confirm="confirmClear"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiArrowDownSLine, RiArrowUpSLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import { authzTestStore } from '@/stores/authzTest'
import type { AuthzResultListItem } from '@/services/api/authzTypes'
import { splitUrl } from '@/components/authz/authzMessage'

const { t } = useI18n()

const query = authzTestStore.resultQuery
const rows = authzTestStore.filteredResults
const stats = authzTestStore.resultStats
const selectedId = authzTestStore.selectedResultId
const filterTargetId = authzTestStore.filterTargetId
const askClear = ref(false)
// 搜索/清空工具条默认收缩，省出空间显示数据
const filterCollapsed = ref(true)

function select(id: number): void {
  void authzTestStore.selectResult(id)
}

function showAll(): void {
  authzTestStore.setFilterTarget(null)
}

async function confirmClear(): Promise<void> {
  askClear.value = false
  await authzTestStore.clearRuns()
}

function rowStyle(row: AuthzResultListItem): Record<string, string> {
  if (!row.color) return {}
  return { backgroundColor: `${row.color}2e` }
}

function formatTime(value: string): string {
  if (!value) return '-'
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z'
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString('zh-CN', { hour12: false })
}

function domainOf(url: string): string {
  return splitUrl(url).domain
}

function pathOf(url: string): string {
  return splitUrl(url).path
}
</script>

<style scoped>
.flat-table {
  @apply flex h-full min-h-0 flex-col bg-white;
}

.table-toolbar {
  @apply flex shrink-0 items-center gap-2 border-b border-gray-200 px-2 py-1;
}

.toolbar-title {
  @apply text-[11px] font-semibold text-gray-700;
}

.toolbar-count {
  @apply rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500;
}

.collapse-toggle {
  @apply inline-flex items-center justify-center w-4 h-4 rounded text-gray-400
    hover:text-gray-600 hover:bg-gray-100 transition-colors;
}

.filter-chip {
  @apply cursor-pointer rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600 hover:bg-blue-100;
}

.table-filter {
  @apply flex shrink-0 items-center gap-1.5 border-b border-gray-100 px-2 py-1;
}

.filter-label {
  @apply shrink-0 text-[11px] text-gray-500;
}

.filter-input {
  @apply h-5 min-w-0 flex-1 rounded border border-gray-200 px-1.5 text-[11px] outline-none focus:border-blue-400;
}

.table-body {
  @apply min-h-0 flex-1 overflow-auto;
}

.empty-area {
  @apply flex h-full items-center justify-center;
}

.data-table {
  @apply w-full border-collapse text-left text-[11px];
}

.data-table thead {
  @apply sticky top-0 z-10 bg-gray-50;
}

.data-table th {
  @apply whitespace-nowrap border-b border-gray-200 px-2 py-1 font-medium text-gray-500;
}

.data-row {
  @apply cursor-pointer;
}

.data-row:hover {
  @apply bg-blue-50/30;
}

.data-row.active {
  outline: 1px solid rgb(var(--c-blue-300));
  outline-offset: -1px;
}

.data-row td {
  @apply max-w-36 truncate border-b border-gray-50 px-2 py-0.5;
}

.row-escalated {
  background: rgb(var(--c-red-500) / 0.06);
}

.row-pending {
  background: rgb(var(--c-amber-500) / 0.05);
}

.col-time {
  @apply w-20;
}

.col-method {
  @apply w-14;
}

.col-num {
  @apply w-14 text-right;
}

.col-judgment {
  @apply w-16;
}

.badge {
  @apply ml-1 rounded bg-blue-50 px-1 text-[9px] text-blue-600;
}

.judgment-chip {
  @apply inline-block rounded px-1.5 py-0.5 text-[9px] font-medium;
}

.judgment-escalated {
  @apply bg-red-50 text-red-600;
}

.judgment-notEscalated {
  @apply bg-emerald-50 text-emerald-600;
}

.judgment-pending {
  @apply bg-amber-50 text-amber-600;
}

.judgment-error {
  @apply bg-gray-100 text-gray-500;
}

.stats-bar {
  @apply shrink-0 border-t border-gray-200 bg-gray-50 px-2 py-1 text-[10px] text-gray-500;
}
</style>
