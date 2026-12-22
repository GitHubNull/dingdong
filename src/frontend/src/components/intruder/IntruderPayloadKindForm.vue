<template>
  <div class="kind-form">
    <p v-if="kind === 'simpleList'" class="hint">{{ t('intruder.kindForm.simpleHint') }}</p>
    <p v-else-if="kind === 'caseModification'" class="hint">{{ t('intruder.kindForm.caseHint') }}</p>
    <p v-else-if="kind === 'characterSubstitution'" class="hint">
      {{ t('intruder.kindForm.charReplaceHint') }}
    </p>

    <template v-if="kind === 'numbers'">
      <div class="field-grid">
        <GInput :label="t('intruder.kindForm.from')" size="sm" type="number" class="w-24" :model-value="String(num('from', 0))" :disabled="disabled" @update:model-value="setNum('from', $event)" />
        <GInput :label="t('intruder.kindForm.to')" size="sm" type="number" class="w-24" :model-value="String(num('to', 100))" :disabled="disabled" @update:model-value="setNum('to', $event)" />
        <GInput :label="t('intruder.kindForm.step')" size="sm" type="number" class="w-20" :model-value="String(num('step', 1))" :disabled="disabled" @update:model-value="setNum('step', $event)" />
        <GSelect :label="t('intruder.kindForm.format')" size="small" class="w-28" :model-value="str('format', 'decimal')" :options="numberFormats" :disabled="disabled" @update:model-value="set('format', $event)" />
      </div>
      <p class="hint">{{ t('intruder.kindForm.numbersHint') }}</p>
    </template>

    <template v-if="kind === 'dates'">
      <div class="field-grid">
        <GInput :label="t('intruder.kindForm.from')" size="sm" class="w-32" placeholder="YYYY-MM-DD" :model-value="str('from', '')" :disabled="disabled" @update:model-value="set('from', $event)" />
        <GInput :label="t('intruder.kindForm.to')" size="sm" class="w-32" placeholder="YYYY-MM-DD" :model-value="str('to', '')" :disabled="disabled" @update:model-value="set('to', $event)" />
        <GInput :label="t('intruder.kindForm.stepAmount')" size="sm" type="number" class="w-20" :model-value="String(num('stepAmount', 1))" :disabled="disabled" @update:model-value="setNum('stepAmount', $event)" />
        <GSelect :label="t('intruder.kindForm.unit')" size="small" class="w-24" :model-value="str('stepUnit', 'days')" :options="dateUnits" :disabled="disabled" @update:model-value="set('stepUnit', $event)" />
        <GInput :label="t('intruder.kindForm.dateFormatLabel')" size="sm" class="w-32" :model-value="str('format', '%Y-%m-%d')" :disabled="disabled" @update:model-value="set('format', $event)" />
      </div>
      <p class="hint">{{ t('intruder.kindForm.dateHint') }}</p>
    </template>

    <template v-if="kind === 'bruteForcer'">
      <GInput :label="t('intruder.kindForm.charset')" size="sm" :model-value="str('charset', '')" :disabled="disabled" @update:model-value="set('charset', $event)" />
      <div class="field-grid">
        <GInput :label="t('intruder.kindForm.minLength')" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('minLength', 1))" :disabled="disabled" @update:model-value="setNum('minLength', $event)" />
        <GInput :label="t('intruder.kindForm.maxLength')" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('maxLength', 2))" :disabled="disabled" @update:model-value="setNum('maxLength', $event)" />
      </div>
      <p class="hint">{{ t('intruder.kindForm.bruteHint', { max: MAX_PAYLOAD_SET_SIZE.toLocaleString() }) }}</p>
    </template>

    <template v-if="kind === 'nullPayloads'">
      <div class="field-grid">
        <GInput :label="t('intruder.kindForm.nullCount')" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('count', 1))" :disabled="disabled" @update:model-value="setNum('count', $event)" />
      </div>
      <p class="hint">{{ t('intruder.kindForm.nullHint') }}</p>
    </template>

    <template v-if="kind === 'caseModification'">
      <GSelect :label="t('intruder.kindForm.caseModeLabel')" size="small" class="w-44" :model-value="str('mode', 'lower')" :options="caseModes" :disabled="disabled" @update:model-value="set('mode', $event)" />
    </template>

    <p v-if="warning" class="warning">{{ warning }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed } from 'vue'

import type { PayloadKind } from '@/services/api'
import { MAX_PAYLOAD_SET_SIZE } from '@/services/api'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'

const props = withDefaults(
  defineProps<{
    kind: PayloadKind
    config: Record<string, unknown>
    disabled?: boolean
  }>(),
  { disabled: false }
)

const emit = defineEmits<{
  'update:config': [value: Record<string, unknown>]
}>()

const numberFormats = [
  { label: t('intruder.kindForm.decimal'), value: 'decimal' },
  { label: t('intruder.kindForm.hex'), value: 'hex' }
]
const dateUnits = [
  { label: t('intruder.kindForm.minutes'), value: 'minutes' },
  { label: t('intruder.kindForm.hours'), value: 'hours' },
  { label: t('intruder.kindForm.days'), value: 'days' }
]
const caseModes = [
  { label: t('intruder.kindForm.lower'), value: 'lower' },
  { label: t('intruder.kindForm.upper'), value: 'upper' },
  { label: t('intruder.kindForm.properName'), value: 'properName' },
  { label: t('intruder.kindForm.alternateCase'), value: 'alternateCase' }
]

function str(key: string, fallback: string): string {
  return typeof props.config[key] === 'string' ? (props.config[key] as string) : fallback
}

function num(key: string, fallback: number): number {
  return typeof props.config[key] === 'number' ? (props.config[key] as number) : fallback
}

function set(key: string, value: unknown): void {
  emit('update:config', { ...props.config, [key]: value })
}

function setNum(key: string, value: string | number): void {
  const numeric = Number(value)
  if (Number.isFinite(numeric)) set(key, Math.trunc(numeric))
}

const warning = computed(() => {
  switch (props.kind) {
    case 'numbers': {
      const from = num('from', 0)
      const to = num('to', 0)
      const step = num('step', 1)
      if (step === 0) return t('intruder.kindForm.errStepZero')
      if ((to >= from && step < 0) || (to < from && step > 0)) {
        return t('intruder.kindForm.errStepDir')
      }
      return ''
    }
    case 'dates': {
      const from = Date.parse(str('from', ''))
      const to = Date.parse(str('to', ''))
      if (Number.isNaN(from) || Number.isNaN(to)) return t('intruder.kindForm.errDateParse')
      if (to < from) return t('intruder.kindForm.errDateOrder')
      return ''
    }
    case 'bruteForcer': {
      if (!str('charset', '')) return t('intruder.kindForm.errCharset')
      if (num('minLength', 1) > num('maxLength', 1)) return t('intruder.kindForm.errLength')
      return ''
    }
    case 'nullPayloads':
      return num('count', 1) < 1 ? t('intruder.kindForm.errCount') : ''
    default:
      return ''
  }
})
</script>

<style scoped>
.kind-form {
  @apply flex flex-col gap-1;
}

.field-grid {
  @apply flex flex-wrap items-end gap-2;
}

:deep(.g-input__label),
:deep(.g-select__label) {
  @apply text-[11px] font-normal text-gray-500;
}

.hint {
  @apply text-[11px] text-gray-400;
}

.warning {
  @apply text-xs text-amber-600;
}
</style>
