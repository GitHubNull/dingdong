<template>
  <div class="g-select-wrapper">
    <label v-if="label" :for="selectId" class="g-select__label">
      {{ label }}
    </label>
    <div class="g-select__container">
      <select
        :id="selectId"
        ref="selectRef"
        :class="[
          'g-select',
          {
            'g-select--disabled': disabled,
            'g-select--error': error,
            'g-select--small': size === 'small',
            'g-select--large': size === 'large'
          }
        ]"
        :value="modelValue"
        :disabled="disabled"
        @change="handleChange"
        @focus="handleFocus"
        @blur="handleBlur"
      >
        <option v-if="placeholder" value="" disabled>{{ placeholder }}</option>
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </option>
      </select>
      <DdArrowDown size="14" class="g-select__arrow" />
    </div>
    <span v-if="error" class="g-select__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { DdArrowDown } from '@/components/ui/icon/ddCompatIcons'
interface SelectOption {
  label: string
  value: string | number
  disabled?: boolean
}

interface Props {
  modelValue?: string | number
  label?: string
  placeholder?: string
  options: SelectOption[]
  disabled?: boolean
  error?: string
  size?: 'small' | 'medium' | 'large'
}

withDefaults(defineProps<Props>(), {
  disabled: false,
  size: 'medium'
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  change: [value: string | number]
}>()

const selectRef = ref<HTMLSelectElement>()
const selectId = computed(() => `g-select-${Math.random().toString(36).substr(2, 9)}`)

const handleChange = (event: Event) => {
  const target = event.target as HTMLSelectElement
  const value = target.value
  emit('update:modelValue', value)
  emit('change', value)
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const focus = () => {
  selectRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-select-wrapper {
  @apply flex flex-col gap-1;
}

.g-select__label {
  @apply text-sm font-medium text-gray-700;
}

.g-select__container {
  @apply relative;
}

.g-select {
  @apply w-full px-3 py-2 pr-8 border border-gray-300 rounded-lg text-sm bg-white appearance-none cursor-pointer transition-all duration-200 outline-none;
}

.g-select:focus {
  @apply border-primary-500 ring-2 ring-primary-500 ring-opacity-20;
}

.g-select--disabled {
  @apply bg-gray-50 text-gray-400 cursor-not-allowed;
}

.g-select--error {
  @apply border-danger-500;
}

.g-select--error:focus {
  @apply border-danger-500 ring-2 ring-danger-500 ring-opacity-20;
}

.g-select--small {
  @apply pl-2 pr-7 py-1.5 text-xs;
}

.g-select--large {
  @apply px-4 py-3 text-base;
}

.g-select__arrow {
  @apply absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none transition-transform;
}

.g-select--small + .g-select__arrow {
  @apply right-2;
}

.g-select:focus + .g-select__arrow {
  @apply text-primary-500;
}

.g-select--disabled + .g-select__arrow {
  @apply text-gray-300;
}

.g-select__error-message {
  @apply text-xs text-danger-500;
}
</style>