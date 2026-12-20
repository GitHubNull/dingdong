<template>
  <div class="g-input-wrapper">
    <label v-if="label" :for="inputId" class="g-input__label">
      {{ label }}
    </label>
    <div class="g-input__container">
      <component :is="resolveFasIcon(prefixIcon)" v-if="prefixIcon" size="16" class="g-input__prefix-icon" />
      <input
        :id="inputId"
        ref="inputRef"
        :class="[
          'g-input',
          `g-input--${size}`,
          {
            'g-input--disabled': disabled,
            'g-input--error': error,
            'g-input--with-prefix': prefixIcon,
            'g-input--with-suffix': suffixIcon || clearable
          }
        ]"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :min="min"
        :max="max"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
        @keyup.enter="handleEnter"
      />
      <button
        v-if="clearable && modelValue"
        class="g-input__clear"
        :title="t('ui.input.clear')"
        :aria-label="t('ui.input.clear')"
        type="button"
        @click="clearValue"
      >
        <DdClose size="14" />
      </button>
      <component :is="resolveFasIcon(suffixIcon)" v-if="suffixIcon" size="16" class="g-input__suffix-icon" />
    </div>
    <span v-if="error" class="g-input__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed } from 'vue'
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import { resolveFasIcon } from '../../../utils/fasIconMap'

interface Props {
  modelValue?: string
  type?: 'text' | 'password' | 'email' | 'number' | 'tel' | 'url' | 'search'
  label?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  error?: string
  prefixIcon?: string
  suffixIcon?: string
  clearable?: boolean
  size?: 'sm' | 'md' | 'lg'
  min?: number
  max?: number
}

const { t } = useI18n()

withDefaults(defineProps<Props>(), {
  type: 'text',
  disabled: false,
  readonly: false,
  clearable: false,
  size: 'md'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  enter: [event: KeyboardEvent]
}>()

const inputRef = ref<HTMLInputElement>()
const inputId = computed(() => `g-input-${Math.random().toString(36).substr(2, 9)}`)

const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', target.value)
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const handleEnter = (event: KeyboardEvent) => {
  emit('enter', event)
}

const clearValue = () => {
  emit('update:modelValue', '')
  inputRef.value?.focus()
}

const focus = () => {
  inputRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-input-wrapper {
  @apply flex flex-col gap-1;
}

.g-input__label {
  @apply text-sm font-medium text-gray-700;
}

.g-input__container {
  @apply relative flex items-center;
}

.g-input {
  @apply w-full px-3 py-2 border border-gray-300 rounded-lg text-sm transition-all duration-200 outline-none;
}

.g-input--sm {
  @apply px-2 py-1.5 text-xs;
}

.g-input--md {
  @apply px-3 py-2 text-sm;
}

.g-input--lg {
  @apply px-4 py-3 text-base;
}

.g-input:focus {
  @apply border-primary-500 ring-2 ring-primary-500 ring-opacity-20;
}

.g-input--disabled {
  @apply bg-gray-50 text-gray-400 cursor-not-allowed;
}

.g-input--error {
  @apply border-danger-500;
}

.g-input--error:focus {
  @apply border-danger-500 ring-2 ring-danger-500 ring-opacity-20;
}

.g-input--with-prefix {
  @apply pl-10;
}

.g-input--with-suffix {
  @apply pr-10;
}

.g-input__prefix-icon,
.g-input__suffix-icon {
  @apply absolute top-1/2 -translate-y-1/2 text-gray-500 text-base;
}

.g-input__prefix-icon {
  @apply left-3;
}

.g-input__suffix-icon {
  @apply right-3;
}

.g-input__clear {
  @apply absolute right-2 top-1/2 -translate-y-1/2 bg-transparent border-0 text-gray-500 cursor-pointer p-1 rounded flex items-center justify-center hover:text-gray-700 hover:bg-gray-100 transition-colors;
}

.g-input__error-message {
  @apply text-xs text-danger-500;
}
</style>