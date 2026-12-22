<template>
  <div class="traffic-list-panel">
    <RequestListFilters
      mode="collapsible"
      surface="traffic"
      :filters="filters"
      :filtered-count="sortedAndFilteredRequests.length"
      :total-count="requestsData.length"
      :advanced-title="t('traffic.list.advancedTitle')"
      @update:filters="updateFilters"
      @reset-filters="resetFilters"
    />

    <div class="load-more-bar">
      <template v-if="trafficStore.hasMore.value">
        <GButton
          variant="secondary"
          size="xs"
          :loading="trafficStore.loadingMore.value"
          @click="loadEarlier"
        >
          {{ t('traffic.list.loadEarlier') }}
        </GButton>
        <span class="text-xs text-gray-500">{{ t('traffic.list.loaded', { count: requestsData.length }) }}</span>
      </template>
      <span v-else-if="trafficStore.initialized.value" class="text-xs text-gray-400">
        {{ t('traffic.list.loadedAll', { count: requestsData.length }) }}
      </span>
    </div>

    <div v-if="selectedIds.size" class="selection-bar">
      <span class="text-xs font-medium text-gray-700">{{ t('traffic.list.selectedCount', { count: selectedIds.size }) }}</span>
      <template v-for="target in sendTargets" :key="target.id">
        <div v-if="target.options" class="relative">
          <GButton
            variant="secondary"
            size="xs"
            :title="target.titleText ?? t(target.titleKey)"
            @click="comparerMenuOpen = !comparerMenuOpen"
          >
            {{ target.labelText ?? t(target.labelKey) }}
          </GButton>
          <div
            v-if="comparerMenuOpen"
            class="absolute left-0 top-full z-30 mt-1 min-w-[140px] rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
          >
            <button
              v-for="option in target.options"
              :key="option.key"
              type="button"
              class="block w-full px-3 py-1.5 text-left text-xs text-gray-700 transition-colors hover:bg-gray-100"
              @click="sendSelected(target, option.opts)"
            >
              {{ t(option.labelKey) }}
            </button>
          </div>
        </div>
        <GButton
          v-else
          variant="secondary"
          size="xs"
          :title="target.titleText ?? t(target.titleKey)"
          @click="sendSelected(target)"
        >
          {{ target.labelText ?? t(target.labelKey) }}
        </GButton>
      </template>
      <GButton variant="secondary" size="xs" :title="t('traffic.list.removeTitle')" @click="removeSelected">
        {{ t('traffic.list.remove') }}
      </GButton>
    </div>

    <div class="flex-1 min-h-0">
      <div v-if="trafficStore.initialized.value && requestsData.length === 0" class="empty-hint">
        <GEmpty :description="t('traffic.list.emptyHint')" />
      </div>
      <div v-else ref="tableRootRef" class="h-full min-h-0">
        <RequestListTable
          :key="tableRefreshKey"
          :requests="orderedAndPaginatedRequests"
          :selected-ids="selectedIds"
          :current-selected-id="currentSelectedId ?? null"
          :sort-column="sortConfig.column"
          :sort-direction="sortConfig.direction"
          :column-widths="localColumnWidths"
          :visible-columns="localVisibleColumns"
          :show-columns="true"
          :select-all-state="selectAllState"
          :is-indeterminate="isIndeterminate"
          :page-size="pageSize"
          :current-page="currentPage"
          :column-order="columnOrder"
          :show-header-actions="false"
          compact-actions
          readonly
          @selection-change="handleSelectionChange"
          @clear-selection="selectedIds = new Set()"
          @row-click="handleRowClick"
          @sort-change="handleTableSort"
          @column-resize="handleColumnResize"
          @column-reorder="handleColumnReorder"
          @open-column-config="showColumnConfig = true"
        >
          <template #titleSuffix>
            <RequestListFiltersToggle surface="traffic" :filters="filters" />
          </template>
        </RequestListTable>
      </div>
    </div>

    <RequestListFooter
      :exporting="exporting"
      :capturing="capturing"
      :selected-on-page-count="selectedOnPageCount"
      :page-rows-count="orderedAndPaginatedRequests.length"
      :current-page="currentPage"
      :page-size="pageSize"
      :total="sortedAndFilteredRequests.length"
      :updating="remoteFilter.updating.value"
      :unevaluated-count="remoteFilter.unevaluatedCount.value"
      :failed-count="remoteFilter.failedCount.value"
      :error="remoteFilter.error.value"
      :warnings="remoteFilter.warnings.value"
      @export="exportCurrentPage"
      @save-screenshot="saveScreenshot"
      @copy-screenshot="copyScreenshot"
      @page-change="handlePageChange"
      @page-size-change="handlePageSizeChange"
      @retry="remoteFilter.retry"
    />

    <ColumnConfigModal
      :show="showColumnConfig"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { RequestItem } from '@/services/api'
import { trafficStore } from '@/stores/traffic'
import { trafficFilterStore } from '@/stores/trafficFilters'
import { trafficViewStore } from '@/stores/trafficView'

const { t } = useI18n()
import { useRequestFiltering } from '@/composables/useRequestFiltering'
import { useRequestListPaging } from '../request-list/composables/useRequestListPaging'
import { useRequestListColumns } from '../request-list/composables/useRequestListColumns'
import { useRequestListExport } from '../request-list/composables/useRequestListExport'
import RequestListFilters from '../request-list/RequestListFilters.vue'
import RequestListFiltersToggle from '../request-list/RequestListFiltersToggle.vue'
import RequestListTable from '../request-list/RequestListTable.vue'
import RequestListFooter from '../request-list/RequestListFooter.vue'
import ColumnConfigModal from '../request-list/config/ColumnConfigModal.vue'
import type { TrafficSendTarget } from './sendTargets'
import type { SendToComparerOptions } from '@/components/comparer/sendToComparer'
import GButton from 'dingdong-ui/components/basic/GButton.vue'

interface Props {
  currentSelectedId?: string | null
  sendTargets: TrafficSendTarget[]
}

withDefaults(defineProps<Props>(), {
  currentSelectedId: null,
  sendTargets: () => []
})

const emit = defineEmits<{
  'request-select': [request: RequestItem]
}>()

const requestsData = computed(() => trafficStore.items.value)

const {
  filters,
  sortConfig,
  sortedAndFilteredRequests,
  remoteFilter,
  resetFilters
} = useRequestFiltering(requestsData, {
  initialFilters: trafficFilterStore.takeInitial(),
  initialSort: trafficViewStore.sortConfig.value ?? undefined
})

watch(filters, (value) => trafficFilterStore.remember(value), { deep: true })
watch(sortConfig, (value) => {
  trafficViewStore.sortConfig.value = { column: value.column, direction: value.direction }
}, { deep: true })

const {
  pageSize,
  currentPage,
  orderedAndPaginatedRequests,
  updateFilters,
  handlePageChange,
  handlePageSizeChange
} = useRequestListPaging(sortedAndFilteredRequests, filters, 100, {
  pageSize: trafficViewStore.pageSize,
  currentPage: trafficViewStore.currentPage
})

const {
  localColumnWidths,
  localVisibleColumns,
  columnOrder,
  tableRefreshKey,
  handleColumnResize,
  updateVisibleColumns,
  handleColumnReorder
} = useRequestListColumns({
  storagePrefix: 'trafficListShot.',
  defaultVisible: { source: true }
})

const selectedIds = trafficViewStore.selectedIds
const showColumnConfig = ref(false)
const comparerMenuOpen = ref(false)

const selectAllState = computed(() => {
  const rows = orderedAndPaginatedRequests.value
  if (rows.length === 0) return false
  return rows.every((row) => selectedIds.value.has(String(row.id)))
})

const isIndeterminate = computed(() => {
  const rows = orderedAndPaginatedRequests.value
  if (rows.length === 0) return false
  const count = rows.filter((row) => selectedIds.value.has(String(row.id))).length
  return count > 0 && count < rows.length
})

const selectedItems = computed(() =>
  sortedAndFilteredRequests.value.filter((item) => selectedIds.value.has(String(item.id)))
)

function handleSelectionChange(ids: string[]): void {
  selectedIds.value = new Set(ids)
}

function handleRowClick(request: RequestItem): void {
  emit('request-select', request)
}

function handleTableSort(sortKey: string, sortOrder: 'asc' | 'desc' | null): void {
  sortConfig.value = { column: sortKey, direction: sortOrder ?? 'desc' }
}

function sendSelected(target: TrafficSendTarget, opts?: SendToComparerOptions): void {
  comparerMenuOpen.value = false
  if (selectedItems.value.length === 0) return
  target.send(selectedItems.value, opts)
}

async function removeSelected(): Promise<void> {
  if (selectedIds.value.size === 0) return
  const ids = [...selectedIds.value]
  trafficViewStore.selectedIds.value = new Set()
  await trafficStore.removeEntries(ids)
}

async function loadEarlier(): Promise<void> {
  await trafficStore.loadEarlier()
}

const tableRootRef = ref<HTMLElement | null>(null)
const {
  exporting,
  capturing,
  selectedOnPageCount,
  exportCurrentPage,
  saveScreenshot,
  copyScreenshot
} = useRequestListExport({
  pageRows: orderedAndPaginatedRequests,
  selectedIds,
  visibleColumns: localVisibleColumns,
  columnOrder,
  tableRootRef
})
</script>

<style scoped>
.traffic-list-panel {
  @apply flex h-full min-h-0 flex-col bg-white;
}
.load-more-bar {
  @apply flex shrink-0 items-center gap-2 border-b border-gray-100 bg-gray-50 px-2 py-1;
}
.selection-bar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50 px-2 py-1;
}
.empty-hint {
  @apply flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-gray-400;
}
</style>
