<template>
  <div class="replay-history-list">
    <FilterComponent
      compact
      :config="filterConfig"
      :model-value="filters"
      @update:model-value="updateFilters"
    />

    <div v-if="history.length > 0" class="filter-count">
      显示 {{ filteredHistory.length }} / {{ history.length }} 条记录
    </div>

    <BaseRequestTable
      v-if="filteredHistory.length > 0"
      :data="filteredHistory"
      :columns="replayHistoryColumns"
      :loading="loading"
      :show-multi-select="false"
      :show-send-to-repeater="false"
      :show-pagination="false"
      fill-height
      row-key="id"
      @row-click="handleRowClick"
      @delete="handleDelete"
    >
      <template #index="{ index }">
        {{ index + 1 }}
      </template>

      <template #cell-replayTime="{ record }">
        {{ formatTime(record.replayTime) }}
      </template>

      <template #actions="{ record }">
        <div class="action-buttons">
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="replayAgain(record)"
            title="重新重放"
            aria-label="重新重放"
          >
            <RiRefreshLine size="16" />
          </GButton>
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="compare(record)"
            title="对比差异"
            aria-label="对比差异"
          >
            <RiArrowLeftRightLine size="16" />
          </GButton>
          <GButton
            variant="toolbar"
            size="sm"
            @click.stop="deleteItem(record)"
            title="删除记录"
            class="delete-btn"
            aria-label="删除记录"
          >
            <RiDeleteBinLine size="16" />
          </GButton>
        </div>
      </template>
    </BaseRequestTable>

    <div v-else class="empty-state">
      <GEmpty
        icon="fas fa-history"
        :title="emptyTitle"
        :description="emptyDescription"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseRequestTable from '../request-list/BaseRequestTable.vue'
import { replayHistoryColumns } from '../request-list/columns/requestColumns'
import FilterComponent from '../common/FilterComponent.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import { RiRefreshLine, RiArrowLeftRightLine, RiDeleteBinLine } from '@remixicon/vue'
import type { RequestItem } from '@/services/api'
import { filterRepeaterRequests, useRepeaterListFilters } from './composables/useRepeaterListFilters'
import { normalizeReplayHistoryItem } from './composables/replayHistoryUtils'

interface Props {
  history: any[]
  selectedId: string | number | null
  hasOriginalSelection?: boolean
  loading?: boolean
}

interface Emits {
  (e: 'select', record: any): void
  (e: 'replay-again', record: any): void
  (e: 'compare', record: any): void
  (e: 'delete', record: any): void
}

const props = withDefaults(defineProps<Props>(), {
  hasOriginalSelection: false,
  loading: false
})

const emit = defineEmits<Emits>()
const { filterConfig, filters, updateFilters } = useRepeaterListFilters('repeaterHistory')

const processedHistory = computed(() => props.history.map((item, index) => (
  normalizeReplayHistoryItem(item, index)
)))
const filteredHistory = computed(() => filterRepeaterRequests(
  processedHistory.value as RequestItem[],
  filters
))
const emptyTitle = computed(() => {
  if (props.history.length > 0) return '没有符合过滤条件的重放历史'
  return props.hasOriginalSelection ? '当前请求暂无重放历史' : '请选择上方请求'
})
const emptyDescription = computed(() => {
  if (props.history.length > 0) return '请调整搜索或过滤条件'
  return props.hasOriginalSelection
    ? '执行重放后，该请求的历史记录将显示在这里'
    : '单击查看单条历史，多选/全选查看所选目标的历史并集'
})

const handleRowClick = (record: any) => emit('select', record)
const handleDelete = (records: any[]) => {
  records.forEach(record => emit('delete', record))
}
const replayAgain = (record: any) => emit('replay-again', record)
const compare = (record: any) => emit('compare', record)
const deleteItem = (record: any) => emit('delete', record)

const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return String(timestamp)
  return date.toLocaleTimeString()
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

.empty-state {
  @apply flex flex-col items-center justify-center flex-1 min-h-0 p-8;
}
</style>
