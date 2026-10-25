<template>
  <div class="g-radio-wrapper">
    <label :class="labelClasses">
      <input
        :id="radioId"
        ref="radioRef"
        type="radio"
        :class="radioClasses"
        :value="value"
        :checked="modelValue === value"
        :disabled="disabled"
        :name="name"
        @change="handleChange"
        @focus="handleFocus"
        @blur="handleBlur"
      />
      <span v-if="$slots.default" class="g-radio__label-text">
        <slot />
      </span>
      <span v-else-if="label" class="g-radio__label-text">
        {{ label }}
      </span>
    </label>
    <span v-if="error" class="g-radio__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface Props {
  modelValue?: string | number | boolean
  value: string | number | boolean
  label?: string
  name?: string
  disabled?: boolean
  error?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  size: 'medium',
  variant: 'primary'
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number | boolean]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  change: [value: string | number | boolean]
}>()

const radioRef = ref<HTMLInputElement>()
const radioId = computed(() => `g-radio-${Math.random().toString(36).substr(2, 9)}`)

const labelClasses = computed(() => {
  const baseClasses = ['flex', 'items-start', 'gap-2', 'cursor-pointer']
  
  if (props.disabled) {
    baseClasses.push('opacity-50', 'cursor-not-allowed')
  }
  
  return baseClasses
})

const radioClasses = computed(() => {
  const baseClasses = ['rounded-full', 'border-2', 'transition-all', 'duration-200', 'focus:ring-2', 'focus:ring-offset-1']
  
  // Size classes
  const sizeClasses = {
    small: ['w-4', 'h-4'],
    medium: ['w-5', 'h-5'],
    large: ['w-6', 'h-6']
  }
  
  // Variant classes
  const variantClasses = {
    default: ['border-gray-300', 'text-gray-600', 'focus:ring-gray-500'],
    primary: ['border-gray-300', 'text-primary-600', 'focus:ring-primary-500'],
    success: ['border-gray-300', 'text-success-600', 'focus:ring-success-500'],
    warning: ['border-gray-300', 'text-warning-600', 'focus:ring-warning-500'],
    danger: ['border-gray-300', 'text-danger-600', 'focus:ring-danger-500']
  }
  
  // Error state
  if (props.error) {
    baseClasses.push('border-danger-500', 'focus:ring-danger-500')
  } else {
    baseClasses.push(...variantClasses[props.variant])
  }
  
  // Disabled state
  if (props.disabled) {
    baseClasses.push('cursor-not-allowed')
  }
  
  return [
    ...baseClasses,
    ...sizeClasses[props.size]
  ]
})

const handleChange = (event: Event) => {
  const target = event.target as HTMLInputElement
  if (target.checked) {
    emit('update:modelValue', props.value)
    emit('change', props.value)
  }
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const focus = () => {
  radioRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-radio-wrapper {
  @apply flex flex-col gap-1;
}

.g-radio__label-text {
  @apply text-sm text-gray-700 select-none;
}

.g-radio__error-message {
  @apply text-xs text-danger-500 ml-7;
}
</style>