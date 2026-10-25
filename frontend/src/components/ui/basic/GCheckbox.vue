<template>
  <div class="g-checkbox-wrapper">
    <label :class="labelClasses">
      <input
        :id="checkboxId"
        ref="checkboxRef"
        type="checkbox"
        :class="checkboxClasses"
        :checked="modelValue"
        :disabled="disabled"
        @change="handleChange"
        @focus="handleFocus"
        @blur="handleBlur"
      />
      <span v-if="$slots.default" class="g-checkbox__label-text">
        <slot />
      </span>
      <span v-else-if="label" class="g-checkbox__label-text">
        {{ label }}
      </span>
    </label>
    <span v-if="error" class="g-checkbox__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface Props {
  modelValue?: boolean
  label?: string
  disabled?: boolean
  error?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false,
  disabled: false,
  size: 'medium',
  variant: 'primary'
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  change: [value: boolean]
}>()

const checkboxRef = ref<HTMLInputElement>()
const checkboxId = computed(() => `g-checkbox-${Math.random().toString(36).substr(2, 9)}`)

const labelClasses = computed(() => {
  const baseClasses = ['flex', 'items-start', 'gap-2', 'cursor-pointer']
  
  if (props.disabled) {
    baseClasses.push('opacity-50', 'cursor-not-allowed')
  }
  
  return baseClasses
})

const checkboxClasses = computed(() => {
  const baseClasses = ['rounded', 'border-2', 'transition-all', 'duration-200', 'focus:ring-2', 'focus:ring-offset-1']
  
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
  const value = target.checked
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
  checkboxRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-checkbox-wrapper {
  @apply flex flex-col gap-1;
}

.g-checkbox__label-text {
  @apply text-sm text-gray-700 select-none;
}

.g-checkbox__error-message {
  @apply text-xs text-danger-500 ml-7;
}
</style>