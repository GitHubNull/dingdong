<template>
  <div class="replay-history-list">
    <FilterComponent
      v-show="!filtersCollapsed"
      compact
      :config="filterConfig"
      :model-value="filters"
      @update:model-value="updateFilters"
    />

    <div v-if="history.length > 0" class="filter-count">
      {{ t('repeater.history.showing', { count: filteredHistory.length, total: history.length }) }}
    </div>

    <BaseRequestTable
      v-if="filteredHistory.length > 0"
      :data="filteredHistory"
      :columns="visibleColumnList"
      :loading="loading"
      :show-multi-select="false"
      :show-send-to-repeater="false"
      :show-pagination="false"
      :sort-key="sortState.field"
      :sort-order="sortState.order"
      fill-height
      row-key="id"
      @sort-change="handleSortChange"
      @row-click="handleRowClick"
      @row-right-click="handleRowRightClick"
      @delete="handleDelete"
    >
      <template #index="{ record }">
        {{ record.index }}
      </template>

      <template #replayTime="{ record }">
        {{ formatTime(record.replayTime) }}
      </template>

      <template #success="{ record }">
        <span class="status-flag" :class="record.success ? 'is-ok' : 'is-fail'">
          {{ record.success ? t('repeater.history.resultOk') : t('repeater.history.resultFail') }}
        </span>
      </template>

      <template #responseSize="{ record }">
        {{ record.responseSize ? formatBytes(record.responseSize) : '-' }}
      </template>

      <template #errorMessage="{ record }">
        <span class="error-text" :title="record.errorMessage">{{ record.errorMessage || '-' }}</span>
      </template>

      <template #actions="{ record }">
        <div class="action-buttons">
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="replayAgain(record)"
            :title="t('repeater.history.replayAgainTitle')"
            :aria-label="t('repeater.history.replayAgainTitle')"
          >
            <DdRefresh size="16" />
          </GButton>
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="compare(record)"
            :title="t('repeater.history.compareTitle')"
            :aria-label="t('repeater.history.compareTitle')"
          >
            <DdSwap size="16" />
          </GButton>
          <GButton
            v-if="!recordHasBinding(record)"
            variant="toolbar"
            size="sm"
            @click.stop="sendToMock(record)"
            :title="t('request.contextMenu.sendToMock')"
            :aria-label="t('request.contextMenu.sendToMock')"
          >
            <DdIcon name="dd-mock" size="16" />
          </GButton>
          <GButton
            v-if="!recordHasBinding(record)"
            variant="toolbar"
            size="sm"
            @click.stop="sendToHammer(record)"
            :title="t('request.contextMenu.sendToHammer')"
            :aria-label="t('request.contextMenu.sendToHammer')"
          >
            <DdIcon name="dd-hammer" size="16" />
          </GButton>
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="deleteItem(record)"
            :title="t('repeater.history.deleteRecordTitle')"
            class="delete-btn"
            :aria-label="t('repeater.history.deleteRecordTitle')"
          >
            <DdDelete size="16" />
          </GButton>
        </div>
      </template>
    </BaseRequestTable>

    <div v-else class="empty-state">
      <GEmpty
        :title="emptyTitle"
        :description="emptyDescription"
      />
    </div>

    <RowContextMenu
      :open="rowMenu.open.value"
      :items="menuItems"
      :x="rowMenu.x.value"
      :y="rowMenu.y.value"
      @close="rowMenu.close"
    />

    <RepeaterColumnConfigModal
      :show="showColumnConfig"
      list-type="history"
      :visible-columns="localVisibleColumns"
      :column-order="columnOrder"
      :current-display-mode="currentWidthMode"
      :columns="localizedColumns"
      :required-columns="REQUIRED_HISTORY_COLUMNS"
      :mode-descriptions="localizedModeDescriptions"
      @close="showColumnConfig = false"
      @update:visible-columns="updateVisibleColumns"
      @update:display-mode="updateDisplayMode"
      @reset-columns="handleResetColumns"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatTimeOnly } from '@/stores/datetimeFormat'
import { computed, ref, watch } from 'vue'

const { t } = useI18n()

import BaseRequestTable from '../request-list/BaseRequestTable.vue'
import FilterComponent from '../common/FilterComponent.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { DdIcon } from '@/components/ui/icon'
import RowContextMenu from '@/components/common/RowContextMenu.vue'
import { useRowContextMenu, type RowMenuItem } from '@/components/common/useRowContextMenu'
import { DdDelete, DdRefresh, DdSwap } from '@/components/ui/icon/ddCompatIcons'
import type { RequestItem } from '@/services/api'
import { hasManualBinding } from '@/services/api/manualPipeline'
import { mockStore } from '@/stores/mock'
import { comparerStore, type ComparerSide } from '@/stores/comparer'
import { sendRequestToHammer } from '@/components/hammer/sendToHammer'
import { buildMessageBytes } from './composables/messageBytes'
import { filterRepeaterRequests, useRepeaterListFilters } from './composables/useRepeaterListFilters'
import { normalizeReplayHistoryItem } from './composables/replayHistoryUtils'
import { useReplayHistoryColumns } from './composables/useReplayHistoryColumns'
import { useReplayHistorySorting } from './composables/useReplayHistorySorting'
import { formatBytes } from './composables/originalRequestFormatters'
import { REQUIRED_HISTORY_COLUMNS } from './config/replayHistoryColumns'
import RepeaterColumnConfigModal from './config/RepeaterColumnConfigModal.vue'

interface Props {
  history: any[]
  selectedId: string | number | null
  hasOriginalSelection?: boolean
  loading?: boolean
  filtersCollapsed?: boolean
}

interface Emits {
  (e: 'select', record: any): void
  (e: 'replay-again', record: any): void
  (e: 'compare', record: any): void
  (e: 'delete', record: any): void
}

const props = withDefaults(defineProps<Props>(), {
  hasOriginalSelection: false,
  loading: false,
  filtersCollapsed: false
})

const emit = defineEmits<Emits>()
const { filterConfig, filters, updateFilters } = useRepeaterListFilters('repeaterHistory')
const {
  showColumnConfig,
  currentWidthMode,
  localVisibleColumns,
  columnOrder,
  visibleColumnList,
  localizedColumns,
  localizedModeDescriptions,
  updateVisibleColumns,
  updateDisplayMode,
  resetColumnConfiguration,
  openColumnConfig
} = useReplayHistoryColumns()

defineExpose({ openColumnConfig })

const { sortState, handleSortChange, clearSort, validateSortableFields } = useReplayHistorySorting()
const sortableFields = computed(() =>
  visibleColumnList.value.filter(column => column.sortable).map(column => column.key)
)
watch(sortableFields, fields => validateSortableFields(fields), { immediate: true })
const handleResetColumns = () => {
  resetColumnConfiguration()
  clearSort()
}

const processedHistory = computed(() => props.history.map((item, index) => (
  normalizeReplayHistoryItem(item, index)
)))
const filteredHistory = computed(() => filterRepeaterRequests(
  processedHistory.value as RequestItem[],
  filters
))
const emptyTitle = computed(() => {
  if (props.history.length > 0) return t('repeater.history.emptyFiltered')
  return props.hasOriginalSelection ? t('repeater.history.emptySelected') : t('repeater.history.emptyNoSelection')
})
const emptyDescription = computed(() => {
  if (props.history.length > 0) return t('repeater.history.hintFiltered')
  return props.hasOriginalSelection
    ? t('repeater.history.hintNoHistory')
    : t('repeater.history.hintSelection')
})

const handleRowClick = (record: any) => emit('select', record)
const rowMenu = useRowContextMenu()
const menuRecord = ref<any | null>(null)
const menuItems = computed<RowMenuItem[]>(() => {
  const record = menuRecord.value
  if (!record) return []
  const hasResponse = Boolean(record.statusCode || record.responseBody || record.responseBodyBase64)
  return [
    {
      label: t('comparer.send.requestLeft'),
      onClick: () => sendMessageToComparer(record, 'request', 'left')
    },
    {
      label: t('comparer.send.requestRight'),
      onClick: () => sendMessageToComparer(record, 'request', 'right')
    },
    {
      label: t('comparer.send.responseLeft'),
      disabled: !hasResponse,
      onClick: () => sendMessageToComparer(record, 'response', 'left')
    },
    {
      label: t('comparer.send.responseRight'),
      disabled: !hasResponse,
      onClick: () => sendMessageToComparer(record, 'response', 'right')
    }
  ]
})
const handleRowRightClick = (record: any, event: MouseEvent) => {
  menuRecord.value = record
  rowMenu.show(event)
}
function sendMessageToComparer(record: RequestItem, type: 'request' | 'response', side: ComparerSide): void {
  const { bytes } = buildMessageBytes(record, type)
  comparerStore.sendToComparer(new TextDecoder('utf-8').decode(bytes), {
    side,
    label: record.url || record.host
  })
}
const handleDelete = (records: any[]) => {
  records.forEach(record => emit('delete', record))
}
const replayAgain = (record: any) => emit('replay-again', record)
const compare = (record: any) => emit('compare', record)
// 绑定条目/历史行（含嵌套 request/originalRequest 的本地历史）不得送往 Mock/并发测试，防止明文外泄。
const recordHasBinding = (record: any) => hasManualBinding(record)
const sendToMock = (record: any) => {
  if (recordHasBinding(record)) return
  void mockStore.prefillFromRequests([record])
}
const sendToHammer = (record: any) => {
  if (recordHasBinding(record)) return
  void sendRequestToHammer(record)
}
const deleteItem = (record: any) => emit('delete', record)

const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return String(timestamp)
  return formatTimeOnly(date)
}
</script>

<style scoped>
.replay-history-list {
  @apply flex flex-col h-full min-h-0;
}

.filter-count {
  @apply shrink-0 px-3 py-1 text-right text-xs text-gray-500 bg-white border-b border-gray-100;
}

.action-buttons {
  @apply flex items-center gap-1;
}

.status-flag {
  @apply text-xs font-medium;
}

.status-flag.is-ok {
  @apply text-green-600;
}

.status-flag.is-fail {
  @apply text-red-600;
}

.error-text {
  @apply block truncate text-xs text-red-600;
}

.empty-state {
  @apply flex flex-col items-center justify-center flex-1 min-h-0 p-8;
}
</style>
