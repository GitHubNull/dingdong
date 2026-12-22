<template>
  <div class="pool-table">
    <div class="pool-table-header grid-row">
      <span class="cell switch">{{ t('intruder.poolTable.enabled') }}</span>
      <span class="cell name">{{ t('intruder.poolTable.name') }}</span>
      <span class="cell num">{{ t('intruder.poolTable.concurrency') }}</span>
      <span class="cell delay">{{ t('intruder.poolTable.delay') }}</span>
      <span class="cell throttle">{{ t('intruder.poolTable.throttle') }}</span>
      <span class="cell actions">{{ t('intruder.poolTable.actions') }}</span>
    </div>

    <div class="pool-table-body">
      <div
        v-for="preset in presets"
        :key="preset.id"
        class="pool-row grid-row"
        :class="{ selected: preset.id === selectedId, active: preset.id === activeId }"
        :title="rowTitle(preset)"
        @click="emit('select', preset.id)"
        @dblclick="handleDblclick($event, preset)"
      >
        <div class="cell switch" @click.stop @dblclick.stop>
          <GSwitch
            size="small"
            :model-value="preset.id === activeId"
            :disabled="running"
            @change="(value: boolean) => emit('toggle', preset, value)"
          />
        </div>
        <div class="cell name">
          <span class="name-text">{{ preset.name }}</span>
          <span v-if="preset.id === activeId" class="active-badge">{{ t('intruder.poolTable.active') }}</span>
        </div>
        <div class="cell num">{{ preset.concurrency }}</div>
        <div class="cell delay">{{ preset.delayMs }}ms</div>
        <div class="cell throttle" :class="{ on: preset.autoThrottle }">
          {{ preset.autoThrottle ? t('intruder.poolTable.on') : '—' }}
        </div>
        <div class="cell actions" @click.stop @dblclick.stop>
          <button type="button" class="row-btn" :title="t('intruder.poolTable.edit')" :disabled="running" @click="emit('edit', preset)">
            <DdEdit size="13" />
          </button>
          <button
            type="button"
            class="row-btn danger"
            :title="t('intruder.poolTable.del')"
            :disabled="running"
            @click="emit('remove', preset)"
          >
            <DdDelete size="13" />
          </button>
        </div>
      </div>

      <GEmpty v-if="!presets.length" size="small" :description="t('intruder.poolTable.empty')">
        <template #actions>
          <GEmptyAction :icon="DdPlus" :label="t('intruder.poolPanel.addNew')" @click="!running && emit('add')" />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { DdDelete, DdEdit, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import type { PoolPreset } from './intruderPoolStorage'
import { delayModeShort } from './poolPresetFormat'

const props = defineProps<{
  presets: PoolPreset[]
  activeId: string | null
  selectedId: string | null
  running: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  toggle: [preset: PoolPreset, enabled: boolean]
  edit: [preset: PoolPreset]
  remove: [preset: PoolPreset]
  add: []
}>()

function rowTitle(preset: PoolPreset): string {
  return t('intruder.poolTable.summary', { c: preset.concurrency, d: preset.delayMs, mode: delayModeShort(preset.delayMode) })
}

function handleDblclick(event: MouseEvent, preset: PoolPreset): void {
  if (props.running) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, label, a')) return
  emit('edit', preset)
}
</script>

<style scoped>
.pool-table {
  @apply border border-gray-200 rounded overflow-hidden bg-white;
}

.grid-row {
  @apply grid items-center;
  grid-template-columns: 44px minmax(0, 1fr) 44px 72px 44px 60px;
}

.pool-table-header {
  @apply h-6 bg-gray-50 border-b border-gray-200 text-[11px] text-gray-500;
}

.pool-table-body {
  @apply max-h-[180px] overflow-auto;
}

.pool-row {
  @apply h-7 border-b border-gray-100 text-xs text-gray-700 cursor-pointer;
}

.pool-row:last-child {
  @apply border-b-0;
}

.pool-row:hover {
  @apply bg-blue-50;
}

.pool-row.active {
  @apply bg-blue-50/70;
}

.pool-row.selected {
  @apply bg-blue-100;
}

.cell {
  @apply px-1.5 truncate;
}

.cell.switch,
.cell.actions {
  @apply flex items-center justify-center px-0;
}

.cell.num,
.cell.delay,
.cell.throttle {
  @apply font-mono text-center;
}

.cell.throttle.on {
  @apply text-amber-600;
}

.cell.actions {
  @apply gap-0.5;
}

.name {
  @apply flex items-center gap-1;
}

.name-text {
  @apply truncate;
}

.active-badge {
  @apply shrink-0 px-1 py-0.5 rounded bg-green-100 text-green-700 text-[10px] leading-none;
}

.row-btn {
  @apply p-0.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-100 disabled:opacity-40;
}

.row-btn.danger {
  @apply hover:text-red-600 hover:bg-red-100;
}
</style>
