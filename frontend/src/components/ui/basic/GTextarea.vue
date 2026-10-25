<template>
  <div class="g-textarea-wrapper">
    <label v-if="label" :for="textareaId" class="g-textarea__label">
      {{ label }}
    </label>
    <div class="g-textarea__container">
      <textarea
        :id="textareaId"
        ref="textareaRef"
        :class="textareaClasses"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :rows="rows"
        :maxlength="maxlength"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
      ></textarea>
      <div v-if="showCounter && maxlength" class="g-textarea__counter">
        {{ (modelValue || '').length }} / {{ maxlength }}
      </div>
    </div>
    <span v-if="error" class="g-textarea__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface Props {
  modelValue?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  error?: string
  rows?: number
  maxlength?: number
  showCounter?: boolean
  resize?: 'none' | 'vertical' | 'horizontal' | 'both'
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  readonly: false,
  rows: 3,
  showCounter: false,
  resize: 'vertical'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  input: [value: string]
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const textareaId = computed(() => `g-textarea-${Math.random().toString(36).substr(2, 9)}`)

const textareaClasses = computed(() => {
  const baseClasses = [
    'w-full', 'px-3', 'py-2', 'border', 'border-gray-300', 'rounded-lg', 'text-sm',
    'placeholder-gray-400', 'transition-all', 'duration-200', 'outline-none',
    'focus:border-primary-500', 'focus:ring-2', 'focus:ring-primary-500', 'focus:ring-opacity-20'
  ]
  
  // Resize classes
  const resizeClasses = {
    none: 'resize-none',
    vertical: 'resize-y',
    horizontal: 'resize-x',
    both: 'resize'
  }
  
  baseClasses.push(resizeClasses[props.resize])
  
  // Error state
  if (props.error) {
    baseClasses.push('border-danger-500', 'focus:border-danger-500', 'focus:ring-danger-500')
  }
  
  // Disabled state
  if (props.disabled) {
    baseClasses.push('bg-gray-50', 'text-gray-400', 'cursor-not-allowed')
  }
  
  // Readonly state
  if (props.readonly) {
    baseClasses.push('bg-gray-50')
  }
  
  return baseClasses
})

const handleInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement
  const value = target.value
  emit('update:modelValue', value)
  emit('input', value)
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const focus = () => {
  textareaRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-textarea-wrapper {
  @apply flex flex-col gap-1;
}

.g-textarea__label {
  @apply text-sm font-medium text-gray-700;
}

.g-textarea__container {
  @apply relative;
}

.g-textarea__counter {
  @apply absolute bottom-2 right-2 text-xs text-gray-400 bg-white px-1 rounded;
}

.g-textarea__error-message {
  @apply text-xs text-danger-500;
}
</style>