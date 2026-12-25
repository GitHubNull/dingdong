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
        <GEmpty :description="t('plugins.table.empty')">
          <template #actions>
            <GEmptyAction :icon="DdPlus" :label="t('plugins.toolbar.add')" @click="emit('import')" />
          </template>
        </GEmpty>
      </template>
    </GTable>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import type { PluginInfo } from '@/services/api'
import GTable from 'dingdong-ui/components/display/GTable.vue'
import GBadge from 'dingdong-ui/components/display/GBadge.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import type { TableColumn } from 'dingdong-ui'

defineProps<{ plugins: PluginInfo[]; selectedId: string }>()

const { t } = useI18n()

const emit = defineEmits<{
  select: [id: string]
  toggle: [id: string, enabled: boolean]
  priority: [id: string, priority: number]
  import: []
}>()

const columns = computed<TableColumn[]>(() => [
  { key: 'enabled', title: t('plugins.table.enabled'), width: '64px', align: 'center' },
  { key: 'priority', title: t('plugins.table.priority'), width: '110px', align: 'center' },
  { key: 'name', title: t('plugins.table.name'), dataIndex: 'name', width: '260px' },
  { key: 'version', title: t('plugins.table.version'), dataIndex: 'version', width: '90px' },
  { key: 'hooks', title: t('plugins.table.hooks'), width: '560px' },
  { key: 'status', title: t('plugins.table.status'), width: '96px', align: 'center' }
])

function handleRowClick(record: PluginInfo) {
  emit('select', record.id)
}

function statusText(status: string): string {
  return (
    ({ stopped: t('plugins.table.statusStopped'), starting: t('plugins.table.statusStarting'), running: t('plugins.table.statusRunning'), error: t('plugins.table.statusError') } as Record<string, string>)[status] || status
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
