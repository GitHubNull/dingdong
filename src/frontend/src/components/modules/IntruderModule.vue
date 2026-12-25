<template>
  <div class="intruder-module">
    <AppSplitter
      class="intruder-layout"
      layout="horizontal"
      :default-split="56"
      :min-percent="35"
      :max-percent="75"
      :min-size="320"
    >
      <template #first>
        <AppSplitter
          class="intruder-left"
          layout="vertical"
          :default-split="38"
          :min-percent="20"
          :max-percent="70"
          :min-size="120"
        >
          <template #first>
            <div class="targets-section">
              <IntruderTargetsPanel :running="intruderStore.running.value" @open-run="openRun" />
            </div>
          </template>

          <template #second>
            <div class="records-section">
              <IntruderRunsPanel
                @open-run="openRun"
                @pause="attack.pause()"
                @resume="attack.resume()"
                @stop="attack.stop()"
              />
            </div>
          </template>
        </AppSplitter>
      </template>

      <template #second>
        <div class="right-panel">
          <IntruderContentPanel
            :state="state"
            :running="intruderStore.running.value"
            :running-target-id="runningTargetId"
            :active-run-id="intruderStore.attackId.value"
            @start="handleStart"
            @open-config="showConfig = true"
            @open-run="openRun"
            @edit-target="handleEditTarget"
          />
        </div>
      </template>
    </AppSplitter>

    <IntruderConfigDialog v-model="showConfig" :running="intruderStore.running.value" />

    <IntruderAttackDialog
      v-model="showAttackDialog"
      :run-id="dialogRunId"
      :paused="intruderStore.paused.value"
      :auto-paused="intruderStore.autoPaused.value"
      @pause="attack.pause()"
      @resume="attack.resume()"
      @stop="attack.stop()"
      @send-to-repeater="handleSendToRepeater"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import type { RequestItem } from '@/services/api'
import AppSplitter from '@/components/layout/AppSplitter.vue'
import IntruderAttackDialog from '@/components/intruder/IntruderAttackDialog.vue'
import IntruderConfigDialog from '@/components/intruder/IntruderConfigDialog.vue'
import IntruderContentPanel from '@/components/intruder/IntruderContentPanel.vue'
import IntruderRunsPanel from '@/components/intruder/IntruderRunsPanel.vue'
import IntruderTargetsPanel from '@/components/intruder/IntruderTargetsPanel.vue'
import { useToast } from '@/composables/useToast'
import { intruderStore } from '@/stores/intruder'

import { useIntruderAttack } from './composables/useIntruderAttack'
import { useIntruderSettings } from './composables/useIntruderSettings'
import { useIntruderState } from './composables/useIntruderState'

const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
}>()

const { warning } = useToast()
const state = useIntruderState()
const settings = useIntruderSettings()
const attack = useIntruderAttack(state, settings)
const showConfig = ref(false)
const showAttackDialog = ref(false)
const dialogRunId = ref<string | null>(null)

const runningTargetId = computed(() => intruderStore.activeRun.value?.targetId ?? null)

function openRun(runId: string): void {
  intruderStore.selectRun(runId)
  dialogRunId.value = runId
  showAttackDialog.value = true
}

async function handleStart(): Promise<void> {
  const error = await attack.start()
  if (error) {
    warning(error)
    return
  }
  const runId = intruderStore.attackId.value
  if (runId) openRun(runId)
}

function handleEditTarget(): void {
  intruderStore.selectRun(null)
}

function handleSendToRepeater(request: RequestItem): void {
  emit('send-to-repeater', [request])
}
</script>

<style scoped>
.intruder-module {
  @apply h-full w-full;
}

.intruder-layout {
  @apply h-full w-full;
}

.intruder-left {
  @apply h-full w-full;
}

.targets-section {
  @apply h-full overflow-hidden flex flex-col;
  min-height: 0;
}

.records-section {
  @apply h-full overflow-hidden flex flex-col;
  min-height: 0;
}

.right-panel {
  @apply h-full overflow-hidden;
  min-height: 0;
}
</style>
