<template>
  <div class="target-editor-panel">
    <div class="panel-header">
      <span class="panel-title">{{ t('intruder.targetEditor.title') }}</span>
      <span v-if="templateErrors.length" class="error-chip" :title="templateErrors[0]">
        {{ t('intruder.targetEditor.invalid') }}
      </span>
      <span
        v-if="unpairedCount"
        class="warn-chip"
        :title="t('intruder.targetEditor.unpairedTitle', { count: unpairedCount })"
      >
        {{ t('intruder.targetEditor.unpaired', { count: unpairedCount }) }}
      </span>

      <div class="target-actions">
        <GSelect
          :model-value="attackType"
          size="small"
          :options="attackTypeOptions"
          class="attack-select"
          @update:model-value="handleAttackType"
        />
        <button type="button" class="mini-btn" :disabled="isRunningTarget" @click="handleAutoMark">
          Auto §
        </button>
        <button type="button" class="mini-btn" :disabled="isRunningTarget" @click="handleClearMarks">
          Clear §
        </button>
        <button type="button" class="mini-btn" :disabled="isRunningTarget" @click="handleAddMark">
          Add §
        </button>
        <span class="pos-count">{{ t('intruder.targetEditor.positions', { count: positions.length }) }}</span>
        <button type="button" class="icon-btn" :title="t('intruder.targetEditor.configTitle')" @click="emit('open-config')">
          <DdSettings size="14" />
        </button>
        <button
          v-if="isRunningTarget && activeRunId"
          type="button"
          class="btn primary"
          @click="emit('open-run', activeRunId)"
        >
          {{ t('intruder.targetEditor.openMsg') }}
        </button>
        <button
          v-else
          type="button"
          class="btn primary"
          :disabled="startDisabled"
          :title="startTitle"
          @click="emit('start')"
        >
          {{ t('intruder.targetEditor.start') }}
        </button>
      </div>
    </div>

    <div class="editor-wrap">
      <IntruderTemplateEditor
        ref="editorRef"
        :text="templateText"
        :markers="markers"
        :readonly="isRunningTarget"
        @update:text="templateText = $event"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, nextTick, ref, watch } from 'vue'
import { DdSettings } from '@/components/ui/icon/ddCompatIcons'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { useToast } from '@/composables/useToast'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import type { useIntruderState } from '@/components/modules/composables/useIntruderState'

import IntruderTemplateEditor from './IntruderTemplateEditor.vue'

const props = defineProps<{
  state: ReturnType<typeof useIntruderState>
  running: boolean
  runningTargetId: string | null
  activeRunId: string | null
}>()

const emit = defineEmits<{
  start: []
  'open-config': []
  'open-run': [runId: string]
}>()

const { warning, info } = useToast()
const state = props.state
const { templateText, attackType, positions, markers, templateErrors } = state
const target = intruderTargetsStore.selectedTarget
const editorRef = ref<InstanceType<typeof IntruderTemplateEditor>>()

const attackTypeOptions = [
  { value: 'sniper', label: 'Sniper' },
  { value: 'batteringRam', label: 'Battering ram' },
  { value: 'pitchfork', label: 'Pitchfork' },
  { value: 'clusterBomb', label: 'Cluster bomb' }
]

const isRunningTarget = computed(
  () => props.running && Boolean(target.value) && target.value?.id === props.runningTargetId
)

const startDisabled = computed(
  () => props.running || positions.value.length === 0 || templateErrors.value.length > 0
)

const startTitle = computed(() => {
  if (props.running) return t('intruder.targetEditor.running')
  if (templateErrors.value.length) return templateErrors.value[0]
  if (!positions.value.length) return t('intruder.targetEditor.noPositions')
  return t('intruder.targetEditor.startTitle')
})

const unpairedCount = computed(() => {
  const total = (templateText.value.match(/§/g) ?? []).length
  return Math.max(0, total - markers.value.length * 2)
})

function handleAttackType(value: string | number): void {
  if (
    value === 'sniper'
    || value === 'batteringRam'
    || value === 'pitchfork'
    || value === 'clusterBomb'
  ) {
    attackType.value = value
  }
}

function handleAutoMark(): void {
  const result = state.autoMark()
  if (result.error) {
    warning(result.error)
    return
  }
  if (!result.added) info(t('intruder.targetEditor.autoMarkInfo'))
}

function handleClearMarks(): void {
  state.clearMarks()
}

const ADD_MARK_MESSAGES = {
  empty: t('intruder.targetEditor.selectFirst'),
  'invalid-boundary': t('intruder.targetEditor.invalidBoundary'),
  'contains-marker': t('intruder.targetEditor.containsMarker'),
  overlaps: t('intruder.targetEditor.overlaps')
} as const

function handleAddMark(): void {
  const selection = editorRef.value?.getSelection() ?? null
  const result = state.addMark(selection)
  if (!result.ok) warning(ADD_MARK_MESSAGES[result.reason])
}

watch(
  () => intruderTargetsStore.selectedTargetId.value,
  () => {
    nextTick(() => editorRef.value?.resetScroll())
  }
)
</script>

<style scoped>
.target-editor-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center gap-1.5 px-2 py-1 border-b border-gray-200 bg-gray-50 shrink-0 overflow-hidden;
}

.panel-title {
  @apply text-xs font-semibold text-gray-700 shrink-0;
}

.error-chip {
  @apply text-[10px] px-1 py-0.5 rounded bg-red-100 text-red-700 whitespace-nowrap shrink-0;
}

.warn-chip {
  @apply text-[10px] px-1 py-0.5 rounded bg-amber-100 text-amber-700 whitespace-nowrap shrink-0;
}

.target-actions {
  @apply flex items-center gap-1 min-w-0 flex-1 justify-end overflow-hidden;
}

.attack-select {
  @apply w-[108px] shrink-0;
}

.attack-select :deep(.g-select) {
  @apply text-xs;
}

.mini-btn {
  @apply text-xs px-1.5 py-0.5 rounded border border-gray-300 text-gray-600 bg-white
         hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0;
}

.pos-count {
  @apply text-xs text-gray-400 whitespace-nowrap shrink-0;
}

.icon-btn {
  @apply inline-flex items-center justify-center p-0.5 rounded text-gray-500
         hover:bg-gray-200 hover:text-gray-700 shrink-0;
}

.btn {
  @apply inline-flex items-center text-xs px-2 py-1 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed
         whitespace-nowrap shrink-0;
}

.btn.primary {
  @apply bg-blue-600 text-on-accent border-blue-600 hover:bg-blue-700;
}

.editor-wrap {
  @apply flex-1 min-h-0 flex flex-col;
}
</style>
