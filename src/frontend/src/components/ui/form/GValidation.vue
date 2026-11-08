<template>
  <div :class="validationClasses">
    <!-- 标签 -->
    <label
      v-if="label || $slots.label"
      :for="inputId"
      :class="labelClasses"
    >
      <slot name="label">
        {{ label }}
      </slot>
      <span v-if="required" class="g-validation__required">*</span>
    </label>
    
    <!-- 输入控件包装器 -->
    <div class="g-validation__control">
      <slot
        :error="hasError"
        :errorMessage="currentErrorMessage"
        :validate="validate"
        :reset="reset"
      ></slot>
    </div>
    
    <!-- 错误信息 -->
    <Transition name="g-validation-error">
      <div v-if="hasError" class="g-validation__error">
        <RiCloseCircleLine size="14" />
        <span>{{ currentErrorMessage }}</span>
      </div>
    </Transition>
    
    <!-- 帮助信息 -->
    <div v-if="help && !hasError" class="g-validation__help">
      {{ help }}
    </div>
    
    <!-- 成功信息 -->
    <div v-if="showSuccess && isValid" class="g-validation__success">
      <RiCheckboxCircleLine size="14" />
      <span>{{ successMessage || t('ui.validation.success') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch, nextTick } from 'vue'
import { RiCheckboxCircleLine, RiCloseCircleLine } from '@remixicon/vue'

export type ValidationRule = {
  required?: boolean
  message?: string
  pattern?: RegExp
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
  validator?: (value: any) => boolean | string | Promise<boolean | string>
  trigger?: 'blur' | 'change' | 'input'
}

export interface ValidationProps {
  modelValue?: any
  label?: string
  rules?: ValidationRule[]
  required?: boolean
  help?: string
  successMessage?: string
  showSuccess?: boolean
  validateTrigger?: 'blur' | 'change' | 'input' | 'manual'
  size?: 'small' | 'medium' | 'large'
  layout?: 'vertical' | 'horizontal'
  labelWidth?: string
}

const { t } = useI18n()

const props = withDefaults(defineProps<ValidationProps>(), {
  required: false,
  showSuccess: false,
  validateTrigger: 'blur',
  size: 'medium',
  layout: 'vertical'
})

const emit = defineEmits<{
  'update:modelValue': [value: any]
  'validation-change': [valid: boolean, message?: string]
}>()

// 生成唯一ID
const inputId = `g-validation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

// 验证状态
const isValidating = ref(false)
const hasError = ref(false)
const currentErrorMessage = ref('')
const isValid = ref(false)

// 监听值变化进行验证
watch(() => props.modelValue, () => {
  if (props.validateTrigger === 'change' || props.validateTrigger === 'input') {
    nextTick(() => {
      validate()
    })
  }
})

const validationClasses = computed(() => {
  return [
    'g-validation',
    `g-validation--${props.size}`,
    `g-validation--${props.layout}`,
    {
      'g-validation--error': hasError.value,
      'g-validation--success': isValid.value && props.showSuccess,
      'g-validation--validating': isValidating.value
    }
  ]
})

const labelClasses = computed(() => {
  const classes = ['g-validation__label']
  
  if (props.layout === 'horizontal' && props.labelWidth) {
    classes.push('g-validation__label--horizontal')
  }
  
  return classes
})

// 验证函数
const validate = async (): Promise<boolean> => {
  if (!props.rules || props.rules.length === 0) {
    resetValidation()
    return true
  }
  
  isValidating.value = true
  hasError.value = false
  currentErrorMessage.value = ''
  isValid.value = false
  
  try {
    const value = props.modelValue
    
    for (const rule of props.rules) {
      // 必填验证
      if (rule.required && (value === undefined || value === null || value === '')) {
        throw new Error(rule.message || t('ui.validation.required'))
      }
      
      // 如果值为空且不是必填，跳过其他验证
      if (!rule.required && (value === undefined || value === null || value === '')) {
        continue
      }
      
      // 正则验证
      if (rule.pattern && !rule.pattern.test(String(value))) {
        throw new Error(rule.message || t('ui.validation.format'))
      }
      
      // 最小值验证
      if (rule.min !== undefined && Number(value) < rule.min) {
        throw new Error(rule.message || t('ui.validation.min', { min: rule.min }))
      }
      
      // 最大值验证
      if (rule.max !== undefined && Number(value) > rule.max) {
        throw new Error(rule.message || t('ui.validation.max', { max: rule.max }))
      }
      
      // 最小长度验证
      if (rule.minLength !== undefined && String(value).length < rule.minLength) {
        throw new Error(rule.message || t('ui.validation.minLength', { count: rule.minLength }))
      }
      
      // 最大长度验证
      if (rule.maxLength !== undefined && String(value).length > rule.maxLength) {
        throw new Error(rule.message || t('ui.validation.maxLength', { count: rule.maxLength }))
      }
      
      // 自定义验证器
      if (rule.validator) {
        const result = await rule.validator(value)
        if (result !== true) {
          throw new Error(typeof result === 'string' ? result : (rule.message || t('ui.validation.failed')))
        }
      }
    }
    
    // 所有验证通过
    isValid.value = true
    emit('validation-change', true)
    return true
    
  } catch (error) {
    hasError.value = true
    currentErrorMessage.value = error instanceof Error ? error.message : t('ui.validation.failed')
    emit('validation-change', false, currentErrorMessage.value)
    return false
  } finally {
    isValidating.value = false
  }
}

// 重置验证状态
const reset = () => {
  resetValidation()
}

const resetValidation = () => {
  hasError.value = false
  currentErrorMessage.value = ''
  isValid.value = false
  isValidating.value = false
  emit('validation-change', true)
}

// 暴露方法
defineExpose({
  validate,
  reset,
  hasError: computed(() => hasError.value),
  errorMessage: computed(() => currentErrorMessage.value),
  isValid: computed(() => isValid.value)
})
</script>

<style scoped>
.g-validation {
  @apply space-y-1;
}

.g-validation--horizontal {
  @apply flex items-start gap-4;
}

/* 尺寸变体 */
.g-validation--small {
  @apply text-sm;
}

.g-validation--large {
  @apply text-base;
}

/* 标签 */
.g-validation__label {
  @apply block font-medium text-gray-700 mb-1;
}

.g-validation--small .g-validation__label {
  @apply text-sm;
}

.g-validation--large .g-validation__label {
  @apply text-base;
}

.g-validation--horizontal .g-validation__label {
  @apply mb-0 pt-2 flex-shrink-0;
}

.g-validation__label--horizontal {
  width: v-bind('props.labelWidth || "120px"');
}

.g-validation__required {
  @apply text-red-500 ml-1;
}

/* 控件包装器 */
.g-validation__control {
  @apply flex-1;
}

.g-validation--horizontal .g-validation__control {
  @apply min-w-0;
}

/* 错误信息 */
.g-validation__error {
  @apply flex items-center gap-1 text-red-600 text-sm mt-1;
}

.g-validation--small .g-validation__error {
  @apply text-xs;
}

.g-validation__error svg {
  @apply flex-shrink-0;
}

/* 帮助信息 */
.g-validation__help {
  @apply text-gray-500 text-sm mt-1;
}

.g-validation--small .g-validation__help {
  @apply text-xs;
}

/* 成功信息 */
.g-validation__success {
  @apply flex items-center gap-1 text-green-600 text-sm mt-1;
}

.g-validation--small .g-validation__success {
  @apply text-xs;
}

.g-validation__success svg {
  @apply flex-shrink-0;
}

/* 验证状态样式 */
.g-validation--error .g-validation__label {
  @apply text-red-700;
}

.g-validation--success .g-validation__label {
  @apply text-green-700;
}

.g-validation--validating .g-validation__label {
  @apply text-blue-700;
}

/* 错误信息动画 */
.g-validation-error-enter-active {
  @apply transition-all duration-200;
}

.g-validation-error-leave-active {
  @apply transition-all duration-150;
}

.g-validation-error-enter-from {
  @apply opacity-0 -translate-y-1;
}

.g-validation-error-leave-to {
  @apply opacity-0 -translate-y-1;
}

/* 响应式 */
@media (max-width: 640px) {
  .g-validation--horizontal {
    @apply flex-col gap-1;
  }
  
  .g-validation--horizontal .g-validation__label {
    @apply pt-0;
  }
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-validation__label {
    @apply text-gray-300;
  }
  
  .g-validation--error .g-validation__label {
    @apply text-red-400;
  }
  
  .g-validation--success .g-validation__label {
    @apply text-green-400;
  }
  
  .g-validation--validating .g-validation__label {
    @apply text-blue-400;
  }
  
  .g-validation__error {
    @apply text-red-400;
  }
  
  .g-validation__help {
    @apply text-gray-400;
  }
  
  .g-validation__success {
    @apply text-green-400;
  }
}
</style>