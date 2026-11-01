<template>
  <div class="plugin-table">
    <GTable
      :columns="columns"
      :data-source="plugins"
      row-key="id"
      size="small"
      table-layout="fixed"
      hoverable
      @row-click="handleRowClick"
    >
      <template #cell-enabled="{ record }">
        <GSwitch
          :model-value="record.enabled"
          size="small"
          @click.stop
          @update:model-value="(value: boolean) => emit('toggle', record.id, value)"
        />
      </template>
      <template #cell-priority="{ record }">
        <GNumberInput
          :model-value="record.priority"
          :min="1"
          :max="999999"
          size="small"
          @click.stop
          @update:model-value="(value: number | undefined) => emit('priority', record.id, Number(value ?? 0))"
        />
      </template>
      <template #cell-name="{ record }">
        <span class="plugin-name" :title="record.description">{{ record.name }}</span>
      </template>
      <template #cell-hooks="{ record }">
        <GBadge
          v-for="hook in record.hooks"
          :key="hook"
          size="small"
          variant="secondary"
          class="hook-badge"
          >{{ hook }}</GBadge
        >
      </template>
      <template #cell-status="{ record }">
        <GBadge
          size="small"
          :variant="statusVariant(record.status)"
          :title="record.lastError || ''"
          >{{ statusText(record.status) }}</GBadge
        >
      </template>
      <template #empty>
        <GEmpty description="还没有插件，点击上方「添加插件」导入" />
      </template>
    </GTable>
  </div>
</template>

<script setup lang="ts">
import type { PluginInfo } from '@/services/api'
import { GTable, GBadge, GEmpty } from '@/components/ui/display'
import { GSwitch, GNumberInput } from '@/components/ui/basic'
import type { TableColumn } from '@/components/ui/types'

defineProps<{ plugins: PluginInfo[]; selectedId: string }>()

const emit = defineEmits<{
  select: [id: string]
  toggle: [id: string, enabled: boolean]
  priority: [id: string, priority: number]
}>()

const columns: TableColumn[] = [
  { key: 'enabled', title: '启用', width: '64px', align: 'center' },
  { key: 'priority', title: '级别', width: '110px', align: 'center' },
  { key: 'name', title: '名称', dataIndex: 'name', width: '260px' },
  { key: 'version', title: '版本', dataIndex: 'version', width: '90px' },
  { key: 'hooks', title: '钩子', width: '560px' },
  { key: 'status', title: '状态', width: '96px', align: 'center' }
]

function handleRowClick(record: PluginInfo) {
  emit('select', record.id)
}

function statusText(status: string): string {
  return (
    { stopped: '已停止', starting: '启动中', running: '运行中', error: '错误' }[status] || status
  )
}

function statusVariant(status: string): 'success' | 'warning' | 'danger' | 'default' {
  return (
    { running: 'success', starting: 'warning', error: 'danger' } as Record<
      string,
      'success' | 'warning' | 'danger'
    >
  )[status] || 'default'
}
</script>

<style scoped>
.plugin-table {
  @apply w-full;
}

.plugin-table :deep(.g-table-wrapper),
.plugin-table :deep(.g-table__container),
.plugin-table :deep(.g-table) {
  @apply w-full;
}

.plugin-name {
  @apply font-medium text-gray-800;
}

.hook-badge {
  @apply mr-1 text-xs;
}
</style>
