<template>
  <div class="g-number-input" :class="numberInputClasses">
    <input
      ref="inputRef"
      v-model="inputValue"
      type="number"
      :class="inputClasses"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :min="min"
      :max="max"
      :step="step"
      @input="handleInput"
      @change="handleChange"
      @focus="handleFocus"
      @blur="handleBlur"
      @keydown="handleKeydown"
    />
    
    <!-- 控制按钮 -->
    <div v-if="controls" class="g-number-input__controls">
      <button
        type="button"
        class="g-number-input__control g-number-input__control--up"
        :disabled="disabled || readonly || (max !== undefined && Number(inputValue) >= max)"
        @click="increment"
        @mousedown="startRepeat(increment)"
        @mouseup="stopRepeat"
        @mouseleave="stopRepeat"
      >
        <RiAddLine size="12" />
      </button>
      <button
        type="button"
        class="g-number-input__control g-number-input__control--down"
        :disabled="disabled || readonly || (min !== undefined && Number(inputValue) <= min)"
        @click="decrement"
        @mousedown="startRepeat(decrement)"
        @mouseup="stopRepeat"
        @mouseleave="stopRepeat"
      >
        <RiSubtractLine size="12" />
      </button>
    </div>

    <!-- 前缀插槽 -->
    <div v-if="$slots.prefix" class="g-number-input__prefix">
      <slot name="prefix"></slot>
    </div>

    <!-- 后缀插槽 -->
    <div v-if="$slots.suffix" class="g-number-input__suffix">
      <slot name="suffix"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { RiAddLine, RiSubtractLine } from '@remixicon/vue'

interface Props {
  modelValue?: number | string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  size?: 'small' | 'medium' | 'large'
  variant?: 'default' | 'bordered' | 'filled'
  min?: number
  max?: number
  step?: number
  precision?: number
  controls?: boolean
  controlsPosition?: 'right' | 'both'
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  placeholder: '',
  disabled: false,
  readonly: false,
  size: 'medium',
  variant: 'default',
  step: 1,
  precision: undefined,
  controls: true,
  controlsPosition: 'right'
})

const emit = defineEmits<{
  'update:modelValue': [value: number | undefined]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  change: [value: number | undefined]
  input: [value: number | undefined]
}>()

const inputRef = ref<HTMLInputElement>()
const inputValue = ref<string>('')
const isFocused = ref(false)
const repeatTimer = ref<ReturnType<typeof setTimeout>>()

// 计算属性
const numberInputClasses = computed(() => {
  const classes = ['g-number-input']
  
  if (props.size) {
    classes.push(`g-number-input--${props.size}`)
  }
  
  if (props.variant) {
    classes.push(`g-number-input--${props.variant}`)
  }
  
  if (props.disabled) {
    classes.push('g-number-input--disabled')
  }
  
  if (props.readonly) {
    classes.push('g-number-input--readonly')
  }
  
  if (isFocused.value) {
    classes.push('g-number-input--focused')
  }
  
  if (props.controls) {
    classes.push('g-number-input--with-controls')
  }
  
  return classes
})

const inputClasses = computed(() => {
  return [
    'g-number-input__input',
    {
      'g-number-input__input--with-controls': props.controls
    }
  ]
})

// 格式化数值
const formatValue = (value: number | string | undefined): string => {
  if (value === undefined || value === null || value === '') {
    return ''
  }
  
  const num = Number(value)
  if (isNaN(num)) {
    return ''
  }
  
  if (props.precision !== undefined) {
    return num.toFixed(props.precision)
  }
  
  return num.toString()
}

// 解析数值
const parseValue = (value: string): number | undefined => {
  if (value === '' || value === undefined) {
    return undefined
  }
  
  const num = Number(value)
  if (isNaN(num)) {
    return undefined
  }
  
  // 应用最小值和最大值限制
  let result = num
  if (props.min !== undefined && result < props.min) {
    result = props.min
  }
  if (props.max !== undefined && result > props.max) {
    result = props.max
  }
  
  // 应用精度
  if (props.precision !== undefined) {
    result = Number(result.toFixed(props.precision))
  }
  
  return result
}

// 监听外部值变化
watch(
  () => props.modelValue,
  (newValue) => {
    inputValue.value = formatValue(newValue)
  },
  { immediate: true }
)

// 事件处理
const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  inputValue.value = target.value
  
  const parsedValue = parseValue(target.value)
  emit('input', parsedValue)
}

const handleChange = (event: Event) => {
  const target = event.target as HTMLInputElement
  const parsedValue = parseValue(target.value)
  
  // 格式化显示值
  inputValue.value = formatValue(parsedValue)
  
  emit('update:modelValue', parsedValue)
  emit('change', parsedValue)
}

const handleFocus = (event: FocusEvent) => {
  isFocused.value = true
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  isFocused.value = false
  
  // 失去焦点时重新格式化值
  const parsedValue = parseValue(inputValue.value)
  inputValue.value = formatValue(parsedValue)
  
  emit('blur', event)
}

const handleKeydown = (event: KeyboardEvent) => {
  // 上箭头增加
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    increment()
  }
  // 下箭头减少
  else if (event.key === 'ArrowDown') {
    event.preventDefault()
    decrement()
  }
}

// 数值增减
const increment = () => {
  if (props.disabled || props.readonly) return
  
  const currentValue = parseValue(inputValue.value) || 0
  const newValue = currentValue + (props.step || 1)
  
  if (props.max !== undefined && newValue > props.max) {
    return
  }
  
  const formattedValue = formatValue(newValue)
  inputValue.value = formattedValue
  
  const parsedValue = parseValue(formattedValue)
  emit('update:modelValue', parsedValue)
  emit('change', parsedValue)
}

const decrement = () => {
  if (props.disabled || props.readonly) return
  
  const currentValue = parseValue(inputValue.value) || 0
  const newValue = currentValue - (props.step || 1)
  
  if (props.min !== undefined && newValue < props.min) {
    return
  }
  
  const formattedValue = formatValue(newValue)
  inputValue.value = formattedValue
  
  const parsedValue = parseValue(formattedValue)
  emit('update:modelValue', parsedValue)
  emit('change', parsedValue)
}

// 重复操作（长按）
const startRepeat = (action: () => void) => {
  stopRepeat()
  
  repeatTimer.value = setTimeout(() => {
    const interval = setInterval(action, 100)
    repeatTimer.value = interval
  }, 500)
}

const stopRepeat = () => {
  if (repeatTimer.value) {
    clearTimeout(repeatTimer.value)
    clearInterval(repeatTimer.value)
    repeatTimer.value = undefined
  }
}

// 公开的方法
const focus = () => {
  nextTick(() => {
    inputRef.value?.focus()
  })
}

const blur = () => {
  inputRef.value?.blur()
}

const select = () => {
  inputRef.value?.select()
}

defineExpose({
  focus,
  blur,
  select
})
</script>

<style scoped>
.g-number-input {
  @apply relative inline-flex items-center;
}

.g-number-input__input {
  @apply w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm 
         placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 
         focus:border-blue-500 transition-colors;
}

.g-number-input__input:disabled {
  @apply bg-gray-50 text-gray-500 cursor-not-allowed;
}

.g-number-input__input:readonly {
  @apply bg-gray-50 cursor-default;
}

/* 尺寸变体 */
.g-number-input--small .g-number-input__input {
  @apply px-2 py-1 text-sm;
}

.g-number-input--large .g-number-input__input {
  @apply px-4 py-3 text-lg;
}

/* 样式变体 */
.g-number-input--bordered .g-number-input__input {
  @apply border-2 border-gray-300;
}

.g-number-input--filled .g-number-input__input {
  @apply bg-gray-50 border-transparent;
}

/* 焦点状态 */
.g-number-input--focused .g-number-input__input {
  @apply ring-2 ring-blue-500 border-blue-500;
}

/* 禁用状态 */
.g-number-input--disabled {
  @apply opacity-60 cursor-not-allowed;
}

/* 控制按钮 */
.g-number-input--with-controls .g-number-input__input {
  @apply pr-8;
}

.g-number-input__controls {
  @apply absolute right-1 top-1/2 transform -translate-y-1/2 flex flex-col;
}

.g-number-input__control {
  @apply w-6 h-4 flex items-center justify-center bg-gray-100 hover:bg-gray-200 
         border border-gray-300 text-gray-600 hover:text-gray-800 
         transition-colors text-xs;
}

.g-number-input__control:disabled {
  @apply bg-gray-50 text-gray-400 cursor-not-allowed hover:bg-gray-50 hover:text-gray-400;
}

.g-number-input__control--up {
  @apply rounded-t border-b-0;
}

.g-number-input__control--down {
  @apply rounded-b;
}

/* 前缀后缀 */
.g-number-input__prefix,
.g-number-input__suffix {
  @apply absolute top-1/2 transform -translate-y-1/2 text-gray-500 pointer-events-none;
}

.g-number-input__prefix {
  @apply left-3;
}

.g-number-input__suffix {
  @apply right-3;
}

/* 隐藏默认的number input spinner */
.g-number-input__input::-webkit-outer-spin-button,
.g-number-input__input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.g-number-input__input[type=number] {
  -moz-appearance: textfield;
}
</style>