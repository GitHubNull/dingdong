<template>
  <div class="datetime-format-field">
    <div class="form-field">
      <span class="field-label">{{ t('settings.ui.datetimeFormat') }}</span>
      <GSelect :model-value="mode" :options="modeOptions" @update:model-value="emitMode" />
      <span class="field-hint">{{ t('settings.ui.datetimeFormatHelp') }}</span>
    </div>

    <div v-if="mode === 'manual'" class="form-field">
      <span class="field-label">{{ t('settings.ui.datetimePattern') }}</span>
      <GSelect :model-value="presetChoice" :options="presetOptions" @update:model-value="emitPreset" />
      <GInput
        v-if="presetChoice === 'custom'"
        :model-value="pattern"
        :placeholder="DEFAULT_DATETIME_PATTERN"
        @update:model-value="emitPattern"
      />
      <span v-if="patternError" class="field-hint field-hint--warn">{{ patternError }}</span>
      <span v-else class="field-hint">{{ t('settings.ui.datetimePatternHelp') }}</span>
    </div>

    <div class="form-field">
      <span class="field-label">{{ t('settings.ui.datetimePreview') }}</span>
      <span class="preview-line">
        <code class="preview-pattern">{{ shownPattern }}</code>
        <span class="preview-value">{{ preview }}</span>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import type { DatetimeFormatMode } from '@/services/api'
import {
  autoPatternForLocale,
  DEFAULT_DATETIME_PATTERN,
  formatByPattern,
  systemLocale,
  validateDatetimePattern
} from '@/utils/datetime'

const props = defineProps<{
  mode: DatetimeFormatMode
  pattern: string
}>()

const emit = defineEmits<{
  'update:mode': [value: DatetimeFormatMode]
  'update:pattern': [value: string]
}>()

const { t } = useI18n()

const PRESET_PATTERNS = [
  'YYYY-MM-DD HH:mm:ss',
  'YYYY年MM月DD日 HH时mm分ss秒',
  'MM/DD/YYYY hh:mm:ss A',
  'DD/MM/YYYY HH:mm:ss',
  'DD.MM.YYYY HH:mm:ss',
  'YYYY/MM/DD HH:mm:ss'
] as const

const modeOptions = computed(() => [
  { value: 'auto', label: t('settings.ui.datetimeModeAuto') },
  { value: 'manual', label: t('settings.ui.datetimeModeManual') }
])

const presetOptions = computed(() => [
  ...PRESET_PATTERNS.map((value, index) => ({
    value,
    label: t(`settings.ui.datetimePreset${index}`)
  })),
  { value: 'custom', label: t('settings.ui.datetimePresetCustom') }
])

// 预设选择是独立本地状态：从预设切到自定义时保留当前模板供编辑，不能只由 pattern 反推
const presetChoice = ref<string>('custom')
watch(
  () => props.pattern,
  (value) => {
    presetChoice.value = (PRESET_PATTERNS as readonly string[]).includes(value) ? value : 'custom'
  },
  { immediate: true }
)

const shownPattern = computed(() =>
  props.mode === 'auto' ? autoPatternForLocale(systemLocale()) : props.pattern
)

const patternError = computed(() =>
  props.mode === 'manual' && presetChoice.value === 'custom'
    ? validateDatetimePattern(props.pattern)
    : null
)

// 预览每秒刷新，秒针可见
const now = ref(new Date())
const timer = setInterval(() => {
  now.value = new Date()
}, 1000)
onBeforeUnmount(() => clearInterval(timer))

const preview = computed(() =>
  validateDatetimePattern(shownPattern.value)
    ? '—'
    : formatByPattern(now.value, shownPattern.value)
)

function emitMode(value: string): void {
  emit('update:mode', value === 'manual' ? 'manual' : 'auto')
}

function emitPreset(value: string): void {
  presetChoice.value = value
  if (value !== 'custom') emit('update:pattern', value)
}

function emitPattern(value: string): void {
  emit('update:pattern', value)
}
</script>

<style scoped>
.datetime-format-field {
  @apply flex flex-col gap-4;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.field-hint--warn {
  @apply text-amber-700;
}
.preview-line {
  @apply flex items-center gap-3;
}
.preview-pattern {
  @apply rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600;
}
.preview-value {
  @apply text-sm text-gray-800;
}
</style>
