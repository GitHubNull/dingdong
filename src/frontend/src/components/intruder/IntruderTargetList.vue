<template>
  <div class="intruder-target-list">
    <IntruderTargetFilterBar v-model="filters" />

    <div class="list-wrap">
      <div class="list-header">
        <div class="cell idx">#</div>
        <div class="cell method">{{ t('intruder.targetList.method') }}</div>
        <div class="cell target">{{ t('intruder.targetList.target') }}</div>
        <div class="cell status">{{ t('intruder.targetList.status') }}</div>
        <div class="cell marks" :title="t('intruder.targetList.marks')">§</div>
        <div class="cell runs" :title="t('intruder.targetList.runs')">{{ t('intruder.targetList.runsCol') }}</div>
        <div class="cell time">{{ t('intruder.targetList.time') }}</div>
      </div>

      <div class="list-body">
        <div
          v-for="(target, index) in filteredTargets"
          :key="target.id"
          class="row"
          :class="{ selected: target.id === selectedId }"
          :title="target.meta.url"
          @click="emit('select', target.id)"
          @contextmenu.prevent="openRowMenu($event, target)"
        >
          <div class="cell idx">{{ index + 1 }}</div>
          <div class="cell method">
            <span class="method-badge" :class="methodClass(target.meta.method)">
              {{ target.meta.method }}
            </span>
          </div>
          <div class="cell target">
            <span class="host">{{ target.meta.host || '-' }}</span>
            <span class="path">{{ target.meta.path }}</span>
          </div>
          <div class="cell status" :class="statusClass(target.meta.statusCode)">
            {{ target.meta.statusCode || '-' }}
          </div>
          <div class="cell marks">{{ markerCount(target) }}</div>
          <div class="cell runs">
            <span>{{ runStats[target.id]?.count ?? 0 }}</span>
            <span v-if="runStats[target.id]?.running" class="running-dot" :title="t('intruder.targetList.running')" />
          </div>
          <div class="cell time">{{ formatTime(target.meta.timestamp ?? target.createdAt) }}</div>
        </div>
      </div>

      <div v-if="!filteredTargets.length" class="empty">
        <GEmpty>
          <template #description>
            <span v-if="targets.length">{{ t('intruder.targetList.noMatch') }}</span>
            <template v-else>
              <p>{{ t('intruder.targetList.empty') }}</p>
              <p class="hint">{{ t('intruder.targetList.emptyHint') }}</p>
            </template>
          </template>
        </GEmpty>
      </div>

      <RowContextMenu
        :open="rowMenu.open.value"
        :items="menuItems"
        :x="rowMenu.x.value"
        :y="rowMenu.y.value"
        @close="rowMenu.close"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, ref } from 'vue'

import type { IntruderTarget } from '@/stores/intruderTargets'
import { markersFromText, stripMarkers } from './templateMarkers'
import { emptyTargetFilter, formatTime, type IntruderTargetFilterState } from './intruderFormat'
import IntruderTargetFilterBar from './IntruderTargetFilterBar.vue'
import RowContextMenu from '@/components/common/RowContextMenu.vue'
import { useRowContextMenu, type RowMenuItem } from '@/components/common/useRowContextMenu'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { comparerStore } from '@/stores/comparer'

interface RunStat {
  count: number
  running: boolean
}

const props = withDefaults(
  defineProps<{
    targets: IntruderTarget[]
    selectedId: string | null
    runStats?: Record<string, RunStat>
  }>(),
  { runStats: () => ({}) }
)

const emit = defineEmits<{
  select: [id: string]
}>()

const filters = ref<IntruderTargetFilterState>(emptyTargetFilter())

const filteredTargets = computed(() => {
  const search = filters.value.search.trim().toLowerCase()
  const method = filters.value.method
  const host = filters.value.host.trim().toLowerCase()
  const status = filters.value.statusCode.trim()
  return props.targets.filter((target) => {
    if (method && target.meta.method !== method) return false
    if (host && !target.meta.host.toLowerCase().includes(host)) return false
    if (status && !String(target.meta.statusCode ?? '').startsWith(status)) return false
    if (search) {
      const haystack =
        `${target.meta.method} ${target.meta.host}${target.meta.path} ${target.meta.url}`.toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })
})

function markerCount(target: IntruderTarget): number {
  return markersFromText(target.templateText).length
}

const rowMenu = useRowContextMenu()
const menuTarget = ref<IntruderTarget | null>(null)
const menuItems = computed<RowMenuItem[]>(() => {
  if (!menuTarget.value) return []
  return [
    {
      label: t('comparer.send.templateLeft'),
      onClick: () => {
        const target = menuTarget.value!
        comparerStore.sendToComparer(stripMarkers(target.templateText), { side: 'left', label: target.meta.url || target.meta.host })
      }
    },
    {
      label: t('comparer.send.templateRight'),
      onClick: () => {
        const target = menuTarget.value!
        comparerStore.sendToComparer(stripMarkers(target.templateText), { side: 'right', label: target.meta.url || target.meta.host })
      }
    }
  ]
})

function openRowMenu(event: MouseEvent, target: IntruderTarget): void {
  menuTarget.value = target
  rowMenu.show(event)
}

function methodClass(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'text-green-600'
    case 'POST':
      return 'text-blue-600'
    case 'PUT':
      return 'text-amber-600'
    case 'PATCH':
      return 'text-orange-600'
    case 'DELETE':
      return 'text-red-600'
    default:
      return 'text-gray-600'
  }
}

function statusClass(status?: number): string {
  if (!status) return 'text-gray-400'
  if (status >= 500) return 'text-red-600'
  if (status >= 400) return 'text-orange-600'
  if (status >= 300) return 'text-blue-600'
  return 'text-green-600'
}
</script>

<style scoped>
.intruder-target-list {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.list-wrap {
  @apply flex flex-col flex-1 min-h-0;
}

.list-header,
.row {
  display: grid;
  grid-template-columns: 28px 50px minmax(0, 1fr) 42px 30px 42px 64px;
  align-items: center;
  font-size: 12px;
}

.list-header {
  @apply bg-gray-50 text-gray-500 border-b border-gray-200 shrink-0;
  height: 24px;
}

.row {
  @apply border-b border-gray-100 cursor-pointer;
  height: 26px;
}

.row:hover {
  @apply bg-blue-50;
}

.row.selected {
  @apply bg-blue-100;
}

.cell {
  @apply px-1 truncate;
}

.method-badge {
  @apply font-mono font-medium;
}

.target {
  @apply flex items-baseline gap-1 min-w-0;
}

.host {
  @apply text-gray-700 font-medium truncate;
}

.path {
  @apply text-gray-400 truncate;
}

.idx,
.marks,
.runs,
.time {
  @apply text-gray-500;
}

.runs {
  @apply flex items-center gap-1;
}

.running-dot {
  @apply inline-block w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse;
}

.empty {
  @apply flex-1 flex flex-col items-center justify-center gap-1 text-xs text-gray-400 p-4;
}

.empty .hint {
  @apply text-gray-300;
}
</style>
