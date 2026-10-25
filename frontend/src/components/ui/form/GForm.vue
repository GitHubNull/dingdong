<template>
  <form 
    :class="formClasses"
    @submit.prevent="handleSubmit"
  >
    <slot></slot>
  </form>
</template>

<script setup lang="ts">
import { computed, provide, reactive } from 'vue'

export interface FormRule {
  required?: boolean
  message?: string
  pattern?: RegExp
  min?: number
  max?: number
  validator?: (value: any) => boolean | string | Promise<boolean | string>
}

export interface FormRules {
  [key: string]: FormRule | FormRule[]
}

interface Props {
  model?: Record<string, any>
  rules?: FormRules
  labelPosition?: 'left' | 'right' | 'top'
  labelWidth?: string
  size?: 'small' | 'medium' | 'large'
  disabled?: boolean
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  labelPosition: 'right',
  labelWidth: '100px',
  size: 'medium',
  disabled: false,
  inline: false
})

const emit = defineEmits<{
  submit: [values: Record<string, any>]
  'validation-error': [errors: Record<string, string>]
}>()

// Form state
const errors = reactive<Record<string, string>>({})

const formClasses = computed(() => {
  const baseClasses = ['g-form']
  
  if (props.inline) {
    baseClasses.push('g-form--inline')
  }
  
  if (props.labelPosition) {
    baseClasses.push(`g-form--label-${props.labelPosition}`)
  }
  
  return baseClasses.join(' ')
})

// Validation functions
const validateField = async (name: string, value: any): Promise<string | null> => {
  if (!props.rules || !props.rules[name]) {
    return null
  }

  const rules = Array.isArray(props.rules[name]) ? props.rules[name] : [props.rules[name]]
  
  for (const rule of rules as FormRule[]) {
    // Required validation
    if (rule.required && (!value || value === '' || (Array.isArray(value) && value.length === 0))) {
      return rule.message || `${name} is required`
    }
    
    // Pattern validation
    if (rule.pattern && value && !rule.pattern.test(value)) {
      return rule.message || `${name} format is invalid`
    }
    
    // Min/Max validation for strings
    if (typeof value === 'string') {
      if (rule.min && value.length < rule.min) {
        return rule.message || `${name} must be at least ${rule.min} characters`
      }
      if (rule.max && value.length > rule.max) {
        return rule.message || `${name} must be no more than ${rule.max} characters`
      }
    }
    
    // Min/Max validation for numbers
    if (typeof value === 'number') {
      if (rule.min && value < rule.min) {
        return rule.message || `${name} must be at least ${rule.min}`
      }
      if (rule.max && value > rule.max) {
        return rule.message || `${name} must be no more than ${rule.max}`
      }
    }
    
    // Custom validator
    if (rule.validator) {
      const result = await rule.validator(value)
      if (result !== true) {
        return typeof result === 'string' ? result : rule.message || `${name} validation failed`
      }
    }
  }
  
  return null
}

const validateAll = async (): Promise<boolean> => {
  const newErrors: Record<string, string> = {}
  
  if (!props.model) {
    return true
  }
  
  for (const [name, value] of Object.entries(props.model)) {
    const error = await validateField(name, value)
    if (error) {
      newErrors[name] = error
    }
  }
  
  // Update errors
  Object.keys(errors).forEach(key => {
    delete errors[key]
  })
  Object.assign(errors, newErrors)
  
  const isValid = Object.keys(newErrors).length === 0
  if (!isValid) {
    emit('validation-error', newErrors)
  }
  
  return isValid
}

const validateField_ = async (name: string) => {
  if (!props.model) return
  
  const error = await validateField(name, props.model[name])
  if (error) {
    errors[name] = error
  } else {
    delete errors[name]
  }
}

const clearValidation = (name?: string) => {
  if (name) {
    delete errors[name]
  } else {
    Object.keys(errors).forEach(key => {
      delete errors[key]
    })
  }
}

const handleSubmit = async () => {
  const isValid = await validateAll()
  if (isValid && props.model) {
    emit('submit', props.model)
  }
}

// Provide form context to form items
provide('gForm', {
  labelPosition: props.labelPosition,
  labelWidth: props.labelWidth,
  size: props.size,
  disabled: props.disabled,
  errors,
  validateField: validateField_,
  clearValidation
})

// Expose methods
defineExpose({
  validate: validateAll,
  validateField: validateField_,
  clearValidation
})
</script>

<style scoped>
.g-form {
  @apply space-y-4;
}

.g-form--inline {
  @apply flex flex-wrap items-center gap-4 space-y-0;
}

.g-form--inline .g-form-item {
  @apply mb-0;
}
</style>