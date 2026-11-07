<template>
  <GModal
    :model-value="modelValue"
    :title="isEditing ? `编辑池预设 — ${preset?.name ?? ''}` : '新建池预设'"
    :width="520"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="intruder-pool-preset-form" @submit.prevent="save">
      <div class="form-grid">
        <GInput
          ref="nameRef"
          label="名称"
          size="sm"
          :model-value="draft.name"
          placeholder="例如：低速池"
          :error="errors.name"
          @update:model-value="draft.name = $event"
        />

        <div class="pair-grid">
          <GInput
            label="并发线程"
            size="sm"
            type="number"
            :min="1"
            :max="32"
            :model-value="String(draft.concurrency)"
            :error="errors.concurrency"
            @update:model-value="setNumber('concurrency', $event)"
          />
          <GInput
            label="延迟 (ms)"
            size="sm"
            type="number"
            :min="0"
            :max="60000"
            :model-value="String(draft.delayMs)"
            :error="errors.delayMs"
            @update:model-value="setNumber('delayMs', $event)"
          />
        </div>

        <div class="pair-grid">
          <GSelect
            label="延迟模式"
            size="small"
            :model-value="draft.delayMode"
            :options="delayOptions"
            @update:model-value="draft.delayMode = $event as DelayMode"
          />
          <GInput
            v-if="draft.delayMode === 'increment'"
            label="每次递增 (ms)"
            size="sm"
            type="number"
            :min="1"
            :max="60000"
            :model-value="String(draft.incrementStepMs)"
            :error="errors.incrementStepMs"
            @update:model-value="setNumber('incrementStepMs', $event)"
          />
        </div>

        <div class="switch-row">
          <GSwitch
            :model-value="draft.autoThrottle"
            @change="draft.autoThrottle = $event"
          />
          <div class="switch-text">
            <span class="switch-label">Automatic throttling（命中下列状态码时自动加倍延迟）</span>
            <span class="switch-hint">只影响后续请求；不会自动恢复。</span>
          </div>
        </div>

        <div v-if="draft.autoThrottle" class="status-block">
          <div class="status-list">
            <span v-for="(status, index) in draft.throttleStatuses" :key="status" class="status-chip">
              {{ status }}
              <button type="button" class="chip-remove" @click="removeStatusAt(index)">×</button>
            </span>
            <span v-if="!draft.throttleStatuses.length" class="status-empty">尚未配置状态码</span>
          </div>
          <div class="status-add" @keydown.enter.prevent>
            <GInput
              size="sm"
              type="number"
              class="w-24"
              :min="100"
              :max="599"
              placeholder="如 429"
              :model-value="statusInput"
              @update:model-value="statusInput = $event"
              @enter="addStatusFromInput"
            />
            <button type="button" class="mini-btn" @click="addStatusFromInput">添加</button>
          </div>
          <p v-if="statusError || errors.throttleStatuses" class="field-error">
            {{ statusError || errors.throttleStatuses }}
          </p>
        </div>
      </div>
    </form>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">取消</button>
      <button type="submit" form="intruder-pool-preset-form" class="footer-btn primary">保存</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import type { DelayMode } from '@/services/api'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GModal from '@/components/ui/feedback/GModal.vue'

import type { PoolPreset } from './intruderPoolStorage'
import {
  DELAY_MODE_OPTIONS,
  addStatus,
  createPresetDraft,
  hasPresetErrors,
  normalizeStatusInput,
  removeStatus as removeStatusFromList,
  validatePresetDraft,
  type PoolPresetDraft,
  type PoolPresetErrors
} from './poolPresetFormat'
import { useNestedModalGuard } from './useNestedModalGuard'

const props = defineProps<{
  modelValue: boolean
  preset: PoolPreset | null
  defaultName?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [draft: PoolPresetDraft]
}>()

const { open, close } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const delayOptions = DELAY_MODE_OPTIONS.map((option) => ({ label: option.label, value: option.value }))
const nameRef = ref<InstanceType<typeof GInput>>()
const errors = ref<PoolPresetErrors>({})
const statusInput = ref('')
const statusError = ref('')

function toDraft(preset: PoolPreset | null): PoolPresetDraft {
  if (!preset) return createPresetDraft(props.defaultName || '默认池')
  return {
    name: preset.name,
    concurrency: preset.concurrency,
    delayMs: preset.delayMs,
    delayMode: preset.delayMode ?? 'fixed',
    incrementStepMs: preset.incrementStepMs ?? 100,
    autoThrottle: preset.autoThrottle ?? false,
    throttleStatuses: [...(preset.throttleStatuses ?? [])]
  }
}

const draft = ref<PoolPresetDraft>(toDraft(props.preset))
const isEditing = computed(() => Boolean(props.preset))

function reset(): void {
  draft.value = toDraft(props.preset)
  errors.value = {}
  statusInput.value = ''
  statusError.value = ''
  nextTick(() => nameRef.value?.focus())
}

watch(
  () => [props.modelValue, props.preset] as const,
  ([visible]) => {
    if (visible) reset()
  },
  { immediate: true }
)

function setNumber(key: 'concurrency' | 'delayMs' | 'incrementStepMs', value: string): void {
  const numeric = Number(value)
  draft.value[key] = Number.isFinite(numeric) ? Math.trunc(numeric) : 0
}

function addStatusFromInput(): void {
  const status = normalizeStatusInput(statusInput.value)
  if (status === null) {
    statusError.value = '请输入 100–599 的整数状态码'
    return
  }
  draft.value.throttleStatuses = addStatus(draft.value.throttleStatuses, status)
  statusInput.value = ''
  statusError.value = ''
}

function removeStatusAt(index: number): void {
  draft.value.throttleStatuses = removeStatusFromList(draft.value.throttleStatuses, index)
}

function save(): void {
  const validation = validatePresetDraft(draft.value)
  errors.value = validation
  if (hasPresetErrors(validation)) return
  emit('save', {
    ...draft.value,
    name: draft.value.name.trim(),
    throttleStatuses: [...draft.value.throttleStatuses]
  })
}
</script>

<style scoped>
.form-grid {
  @apply flex flex-col gap-2.5 px-1 py-1;
}

:deep(.g-input__label),
:deep(.g-select__label) {
  @apply text-[11px] font-normal text-gray-500;
}

.pair-grid {
  @apply grid grid-cols-2 gap-2;
}

.switch-row {
  @apply flex items-start gap-2;
}

.switch-text {
  @apply flex flex-col gap-0.5;
}

.switch-label {
  @apply text-xs text-gray-600;
}

.switch-hint {
  @apply text-[11px] text-gray-400;
}

.status-block {
  @apply flex flex-col gap-1.5 rounded border border-gray-200 bg-gray-50/60 px-2 py-1.5;
}

.status-list {
  @apply flex flex-wrap items-center gap-1;
}

.status-chip {
  @apply inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-xs;
}

.chip-remove {
  @apply text-amber-500 hover:text-amber-800;
}

.status-empty {
  @apply text-[11px] text-gray-400;
}

.status-add {
  @apply flex items-center gap-1;
}

.field-error {
  @apply text-xs text-red-500;
}

.footer-btn {
  @apply px-3 py-1 rounded border border-gray-300 text-xs text-gray-600 bg-white hover:bg-gray-50;
}

.footer-btn.primary {
  @apply border-blue-500 bg-blue-500 text-white hover:bg-blue-600;
}
</style>
