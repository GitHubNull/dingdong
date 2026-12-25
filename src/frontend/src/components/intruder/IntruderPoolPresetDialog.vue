<template>
  <GModal
    :model-value="modelValue"
    :title="isEditing ? t('intruder.poolDialog.titleEdit', { name: preset?.name ?? '' }) : t('intruder.poolDialog.titleNew')"
    :width="520"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="intruder-pool-preset-form" @submit.prevent="save">
      <div class="form-grid">
        <GInput
          ref="nameRef"
          :label="t('intruder.poolDialog.name')"
          size="sm"
          :model-value="draft.name"
          :placeholder="t('intruder.poolDialog.namePlaceholder')"
          :error="errors.name"
          @update:model-value="draft.name = $event"
        />

        <div class="pair-grid">
          <GInput
            :label="t('intruder.poolDialog.concurrency')"
            size="sm"
            type="number"
            :min="1"
            :max="32"
            :model-value="String(draft.concurrency)"
            :error="errors.concurrency"
            @update:model-value="setNumber('concurrency', $event)"
          />
          <GInput
            :label="t('intruder.poolDialog.delay')"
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
            :label="t('intruder.poolDialog.delayMode')"
            size="small"
            :model-value="draft.delayMode"
            :options="delayOptions"
            @update:model-value="draft.delayMode = $event as DelayMode"
          />
          <GInput
            v-if="draft.delayMode === 'increment'"
            :label="t('intruder.poolDialog.ramp')"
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
            <span class="switch-label">{{ t('intruder.poolDialog.throttle') }}</span>
            <span class="switch-hint">{{ t('intruder.poolDialog.throttleHint') }}</span>
          </div>
        </div>

        <div v-if="draft.autoThrottle" class="status-block">
          <div class="status-list">
            <span v-for="(status, index) in draft.throttleStatuses" :key="status" class="status-chip">
              {{ status }}
              <button type="button" class="chip-remove" @click="removeStatusAt(index)">×</button>
            </span>
            <span v-if="!draft.throttleStatuses.length" class="status-empty">{{ t('intruder.poolDialog.statusEmpty') }}</span>
          </div>
          <div class="status-add" @keydown.enter.prevent>
            <GInput
              size="sm"
              type="number"
              class="w-24"
              :min="100"
              :max="599"
              :placeholder="t('intruder.poolDialog.statusPlaceholder')"
              :model-value="statusInput"
              @update:model-value="statusInput = $event"
              @enter="addStatusFromInput"
            />
            <button type="button" class="mini-btn" @click="addStatusFromInput">{{ t('intruder.poolDialog.add') }}</button>
          </div>
          <p v-if="statusError || errors.throttleStatuses" class="field-error">
            {{ statusError || errors.throttleStatuses }}
          </p>
        </div>
      </div>
    </form>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">{{ t('intruder.poolDialog.cancel') }}</button>
      <button type="submit" form="intruder-pool-preset-form" class="footer-btn primary">{{ t('intruder.poolDialog.save') }}</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import type { DelayMode } from '@/services/api'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

import type { PoolPreset } from './intruderPoolStorage'
import {
  delayModeOptions,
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

const delayOptions = computed(() => delayModeOptions())
const nameRef = ref<InstanceType<typeof GInput>>()
const errors = ref<PoolPresetErrors>({})
const statusInput = ref('')
const statusError = ref('')

function toDraft(preset: PoolPreset | null): PoolPresetDraft {
  if (!preset) return createPresetDraft(props.defaultName || t('intruder.poolDialog.defaultName'))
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
    statusError.value = t('intruder.poolDialog.statusError')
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
  @apply border-blue-500 bg-blue-500 text-on-accent hover:bg-blue-600;
}
</style>
