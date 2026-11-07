<template>
  <div class="targets-panel">
    <div class="panel-header">
      <span class="panel-title">
        <RiCrosshairLine size="14" />
        攻击目标
      </span>
      <div class="panel-actions">
        <button
          v-if="running && activeRun"
          type="button"
          class="running-chip"
          :title="`打开 #${activeRun.runNo} 攻击报文`"
          @click="openActiveRun"
        >
          攻击中 #{{ activeRun.runNo }} · {{ activeRun.done }}/{{ activeRun.total }}
        </button>
        <span class="count">{{ targets.length }} 个</span>
        <button
          type="button"
          class="icon-btn"
          :disabled="!selectedId || running"
          :title="running ? '攻击进行中不可删除目标' : '删除当前目标'"
          @click="requestDelete"
        >
          <RiDeleteBinLine size="14" />
        </button>
      </div>
    </div>
    <div class="panel-body">
      <IntruderTargetList
        :targets="targets"
        :selected-id="selectedId"
        :run-stats="runStats"
        @select="handleSelect"
      />
    </div>

    <GConfirm
      v-model="showDeleteConfirm"
      title="删除攻击目标"
      :content="deleteContent"
      type="warning"
      confirm-text="删除"
      confirm-button-type="danger"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiCrosshairLine, RiDeleteBinLine } from '@remixicon/vue'

import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import IntruderTargetList from './IntruderTargetList.vue'
import { useToast } from '@/composables/useToast'
import { intruderStore } from '@/stores/intruder'
import { intruderTargetsStore } from '@/stores/intruderTargets'

defineProps<{ running: boolean }>()
const emit = defineEmits<{
  'open-run': [runId: string]
}>()

const { warning } = useToast()
const targets = intruderTargetsStore.targets
const selectedId = intruderTargetsStore.selectedTargetId
const activeRun = intruderStore.activeRun
const showDeleteConfirm = ref(false)

const runStats = computed(() => {
  const stats: Record<string, { count: number; running: boolean }> = {}
  for (const run of intruderStore.runs.value) {
    const entry = stats[run.targetId] ?? { count: 0, running: false }
    entry.count += 1
    if (run.status === 'running') entry.running = true
    stats[run.targetId] = entry
  }
  return stats
})

const selectedRunCount = computed(() =>
  selectedId.value ? intruderStore.runsForTarget(selectedId.value).length : 0
)

const deleteContent = computed(() =>
  selectedRunCount.value > 0
    ? `将同时删除该目标的 ${selectedRunCount.value} 次攻击记录与报文（仅内存），确定继续？`
    : '确定删除当前攻击目标？'
)

function handleSelect(id: string): void {
  intruderTargetsStore.selectTarget(id)
}

function openActiveRun(): void {
  const run = activeRun.value
  if (!run) return
  intruderTargetsStore.selectTarget(run.targetId)
  emit('open-run', run.attackId)
}

function requestDelete(): void {
  if (!selectedId.value) return
  showDeleteConfirm.value = true
}

function confirmDelete(): void {
  showDeleteConfirm.value = false
  const id = selectedId.value
  if (!id) return
  if (!intruderTargetsStore.removeTargets([id])) {
    warning('攻击进行中，无法删除目标')
  }
}
</script>

<style scoped>
.targets-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center justify-between gap-2 px-2 py-1 border-b border-gray-200 bg-gray-50 shrink-0 overflow-hidden;
}

.panel-title {
  @apply flex items-center gap-1 text-xs font-semibold text-gray-700 shrink-0;
}

.panel-actions {
  @apply flex items-center gap-1.5 min-w-0;
}

.running-chip {
  @apply text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 whitespace-nowrap
         hover:bg-blue-200;
}

.count {
  @apply text-xs text-gray-400 whitespace-nowrap;
}

.icon-btn {
  @apply inline-flex items-center justify-center p-0.5 rounded text-gray-500
         hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed;
}

.panel-body {
  @apply flex-1 min-h-0 overflow-hidden;
}
</style>
