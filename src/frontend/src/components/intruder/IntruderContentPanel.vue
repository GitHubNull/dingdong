<template>
  <IntruderRunSnapshotPanel
    v-if="selectedRun"
    :run="selectedRun"
    @open-run="emit('open-run', $event)"
    @edit-template="emit('edit-target')"
  />
  <IntruderTargetEditorPanel
    v-else-if="selectedTarget"
    :state="state"
    :running="running"
    :running-target-id="runningTargetId"
    :active-run-id="activeRunId"
    @start="emit('start')"
    @open-config="emit('open-config')"
    @open-run="emit('open-run', $event)"
  />
  <div v-else class="empty">
    <GEmpty>
      <template #description>
        <p>{{ t('intruder.contentPanel.intro') }}</p>
        <p class="hint">{{ t('intruder.contentPanel.hint') }}</p>
      </template>
    </GEmpty>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

import { intruderStore } from '@/stores/intruder'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import type { useIntruderState } from '@/components/modules/composables/useIntruderState'

import IntruderRunSnapshotPanel from './IntruderRunSnapshotPanel.vue'
import IntruderTargetEditorPanel from './IntruderTargetEditorPanel.vue'

defineProps<{
  state: ReturnType<typeof useIntruderState>
  running: boolean
  runningTargetId: string | null
  activeRunId: string | null
}>()

const emit = defineEmits<{
  start: []
  'open-config': []
  'open-run': [runId: string]
  'edit-target': []
}>()

const selectedRun = intruderStore.selectedRun
const selectedTarget = intruderTargetsStore.selectedTarget
</script>

<style scoped>
.empty {
  @apply h-full flex flex-col items-center justify-center gap-1 text-xs text-gray-400 p-4 bg-white;
}

.empty .hint {
  @apply text-gray-300;
}
</style>
