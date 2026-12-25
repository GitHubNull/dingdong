<template>
  <div class="targets-panel">
    <div class="panel-header">
      <span class="panel-title">
        <DdIcon name="dd-intruder" size="14" />
        {{ t('intruder.targetsPanel.title') }}
      </span>
      <div class="panel-actions">
        <button
          v-if="running && activeRun"
          type="button"
          class="running-chip"
          :title="t('intruder.targetsPanel.openRunTitle', { no: activeRun.runNo })"
          @click="openActiveRun"
        >
          {{ t('intruder.targetsPanel.attacking', { no: activeRun.runNo, done: activeRun.done, total: activeRun.total }) }}
        </button>
        <span class="count">{{ t('intruder.targetsPanel.count', { count: targets.length }) }}</span>
        <button
          type="button"
          class="icon-btn"
          :disabled="!selectedId || running"
          :title="running ? t('intruder.targetsPanel.delRunningTitle') : t('intruder.targetsPanel.delTitle')"
          @click="requestDelete"
        >
          <DdDelete size="14" />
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
      :title="t('intruder.targetsPanel.delConfirmTitle')"
      :content="deleteContent"
      type="warning"
      :confirm-text="t('intruder.targetsPanel.delConfirm')"
      confirm-button-type="danger"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, ref } from 'vue'
import { DdDelete } from '@/components/ui/icon/ddCompatIcons'
import { DdIcon } from '@/components/ui/icon'

import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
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
    ? t('intruder.targetsPanel.delCascade', { count: selectedRunCount.value })
    : t('intruder.targetsPanel.delSingle')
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
    warning(t('intruder.targetsPanel.delBlocked'))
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
