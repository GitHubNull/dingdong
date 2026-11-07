<template>
  <div :class="formItemClasses">
    <label 
      v-if="label && labelPosition !== 'top'"
      :for="fieldId"
      :class="labelClasses"
      :style="labelStyle"
    >
      <span v-if="required" class="g-form-item__required">*</span>
      {{ label }}
    </label>
    
    <div class="g-form-item__content">
      <label 
        v-if="label && labelPosition === 'top'"
        :for="fieldId"
        class="g-form-item__label--top"
      >
        <span v-if="required" class="g-form-item__required">*</span>
        {{ label }}
      </label>
      
      <div class="g-form-item__control">
        <slot :error="currentError" :validate="handleValidate"></slot>
      </div>
      
      <div v-if="currentError || help" class="g-form-item__feedback">
        <span v-if="currentError" class="g-form-item__error">
          {{ currentError }}
        </span>
        <span v-else-if="help" class="g-form-item__help">
          {{ help }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'

interface Props {
  label?: string
  name?: string
  required?: boolean
  help?: string
  error?: string
  labelPosition?: 'left' | 'right' | 'top'
  labelWidth?: string
}

const props = defineProps<Props>()

// Inject form context
interface FormContext {
  labelPosition: string
  labelWidth: string
  size: string
  disabled: boolean
  errors: Record<string, string>
  validateField: (name: string) => void
  clearValidation: (name: string) => void
}

const formContext = inject<FormContext>('gForm', {
  labelPosition: 'right',
  labelWidth: '100px',
  size: 'medium',
  disabled: false,
  errors: {},
  validateField: () => {},
  clearValidation: () => {}
})

const fieldId = ref(`g-form-item-${Math.random().toString(36).substr(2, 9)}`)

// Computed properties
const labelPosition = computed(() => props.labelPosition || formContext.labelPosition)
const labelWidth = computed(() => props.labelWidth || formContext.labelWidth)

const currentError = computed(() => {
  return props.error || (props.name ? formContext.errors[props.name] : '')
})

const formItemClasses = computed(() => {
  const baseClasses = ['g-form-item']
  
  if (labelPosition.value === 'top') {
    baseClasses.push('g-form-item--vertical')
  } else {
    baseClasses.push('g-form-item--horizontal')
  }
  
  if (currentError.value) {
    baseClasses.push('g-form-item--error')
  }
  
  if (props.required) {
    baseClasses.push('g-form-item--required')
  }
  
  return baseClasses.join(' ')
})

const labelClasses = computed(() => {
  const baseClasses = [
    'g-form-item__label',
    'text-sm font-medium text-gray-700'
  ]
  
  if (labelPosition.value === 'left') {
    baseClasses.push('text-left')
  } else if (labelPosition.value === 'right') {
    baseClasses.push('text-right')
  }
  
  return baseClasses.join(' ')
})

const labelStyle = computed(() => {
  if (labelPosition.value !== 'top') {
    return {
      width: labelWidth.value,
      minWidth: labelWidth.value
    }
  }
  return {}
})

// Methods
const handleValidate = () => {
  if (props.name) {
    formContext.validateField(props.name)
  }
}

// Watch for error changes
watch(() => props.error, (newError) => {
  if (newError && props.name) {
    formContext.clearValidation(props.name)
  }
})
</script>

<style scoped>
.g-form-item {
  @apply mb-4;
}

.g-form-item--horizontal {
  @apply flex items-start gap-4;
}

.g-form-item--vertical {
  @apply flex flex-col;
}

.g-form-item__label {
  @apply flex-shrink-0 leading-8;
}

.g-form-item__label--top {
  @apply block text-sm font-medium text-gray-700 mb-1;
}

.g-form-item__content {
  @apply flex-1 min-w-0;
}

.g-form-item__control {
  @apply w-full;
}

.g-form-item__feedback {
  @apply mt-1;
}

.g-form-item__error {
  @apply text-xs text-danger-500;
}

.g-form-item__help {
  @apply text-xs text-gray-500;
}

.g-form-item__required {
  @apply text-danger-500 mr-1;
}

/* Error state styles */
.g-form-item--error .g-form-item__label {
  @apply text-danger-600;
}
</style>