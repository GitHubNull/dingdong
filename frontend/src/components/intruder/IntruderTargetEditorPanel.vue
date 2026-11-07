<template>
  <div class="target-editor-panel">
    <div class="panel-header">
      <span class="panel-title">目标模板</span>
      <span v-if="templateErrors.length" class="error-chip" :title="templateErrors[0]">
        模板无效
      </span>
      <span
        v-if="unpairedCount"
        class="warn-chip"
        :title="`${unpairedCount} 个未成对 § 会按字面文本处理`"
      >
        未成对 § {{ unpairedCount }}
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
        <span class="pos-count">{{ positions.length }} 个位置</span>
        <button type="button" class="icon-btn" title="攻击配置" @click="emit('open-config')">
          <RiSettings3Line size="14" />
        </button>
        <button
          v-if="isRunningTarget && activeRunId"
          type="button"
          class="btn primary"
          @click="emit('open-run', activeRunId)"
        >
          打开报文
        </button>
        <button
          v-else
          type="button"
          class="btn primary"
          :disabled="startDisabled"
          :title="startTitle"
          @click="emit('start')"
        >
          开始攻击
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
import { computed, nextTick, ref, watch } from 'vue'
import { RiSettings3Line } from '@remixicon/vue'

import GSelect from '@/components/ui/basic/GSelect.vue'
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
  if (props.running) return '攻击进行中'
  if (templateErrors.value.length) return templateErrors.value[0]
  if (!positions.value.length) return '请先用 § 标记至少一个位置'
  return '开始攻击并打开报文窗口'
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
  if (!result.added) info('未发现可自动标记的参数')
}

function handleClearMarks(): void {
  state.clearMarks()
}

const ADD_MARK_MESSAGES = {
  empty: '请先在模板中选中一段文本',
  'invalid-boundary': '选区边界无效，请重新选择',
  'contains-marker': '选区不能包含 § 标记',
  overlaps: '选区与已有 § 标记重叠'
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
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700;
}

.editor-wrap {
  @apply flex-1 min-h-0 flex flex-col;
}
</style>
