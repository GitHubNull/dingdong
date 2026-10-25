<template>
  <div class="replay-history-list">
    <!-- 重放历史表格 -->
    <BaseRequestTable
      :data="processedHistory"
      :columns="replayHistoryColumns"
      :loading="loading"
      :show-multi-select="false"
      :show-send-to-repeater="false"
      :show-pagination="false"
      row-key="id"
      @row-click="handleRowClick"
      @delete="handleDelete"
    >
      <!-- 自定义列插槽 -->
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

    <!-- 空状态 -->
    <div v-if="history.length === 0" class="empty-state">
      <GEmpty
        icon="fas fa-history"
        title="暂无重放历史"
        description="选择请求并执行重放后，历史记录将显示在这里"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseRequestTable from '../request-list/BaseRequestTable.vue'
import { replayHistoryColumns } from '../request-list/columns/requestColumns'
import GButton from '@/components/ui/basic/GButton.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import { RiRefreshLine, RiArrowLeftRightLine, RiDeleteBinLine } from '@remixicon/vue'

interface Props {
  history: any[]
  selectedId: string | number | null
  loading?: boolean
}

interface Emits {
  (e: 'select', record: any): void
  (e: 'replay-again', record: any): void
  (e: 'compare', record: any): void
  (e: 'delete', record: any): void
}

const props = withDefaults(defineProps<Props>(), {
  loading: false
})

const emit = defineEmits<Emits>()

// 处理历史数据
const processedHistory = computed(() => {
  return props.history.map((item, index) => {
    const statusCode = item.statusCode ?? item.status_code
      ?? item.response?.statusCode ?? item.response?.status_code ?? '-'
    return {
      ...item,
      index: index + 1,
      method: item.method || item.request?.method || '-',
      url: item.url || item.request?.url || '-',
      statusCode,
      status: statusCode,
      duration: item.duration ?? item.responseTime ?? 0,
      replayTime: item.replayTime || item.timestamp || item.executed_at
    }
  })
})

// 事件处理
const handleRowClick = (record: any) => {
  emit('select', record)
}

const handleDelete = (records: any[]) => {
  records.forEach(record => {
    emit('delete', record)
  })
}

const replayAgain = (record: any) => {
  emit('replay-again', record)
}

const compare = (record: any) => {
  emit('compare', record)
}

const deleteItem = (record: any) => {
  emit('delete', record)
}

// 格式化方法
const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return String(timestamp)
  return date.toLocaleTimeString()
}
</script>

<style scoped>
.replay-history-list {
  @apply flex flex-col h-full;
}

.action-buttons {
  @apply flex items-center gap-1;
}

.empty-state {
  @apply flex flex-col items-center justify-center flex-1 p-8;
}
</style>