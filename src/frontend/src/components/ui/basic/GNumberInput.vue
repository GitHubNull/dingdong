<template>
  <div class="g-number-input" :class="numberInputClasses">
    <div v-if="$slots.prefix" class="g-number-input__prefix">
      <slot name="prefix"></slot>
    </div>
    <input
      ref="inputRef"
      v-model="inputValue"
      type="number"
      :class="inputClasses"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly || stepOnly"
      :min="min"
      :max="max"
      :step="step"
      @input="handleInput"
      @change="handleChange"
      @focus="handleFocus"
      @blur="handleBlur"
      @keydown="handleKeydown"
      @paste="stepOnly && $event.preventDefault()"
    />
    <div v-if="$slots.suffix" class="g-number-input__suffix">
      <slot name="suffix"></slot>
    </div>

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
        <DdPlus size="12" />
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
        <DdMinus size="12" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, useSlots } from 'vue'
import { DdMinus, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import {
  buildNumberInputClasses,
  buildNumberInputFieldClasses,
  formatNumericValue,
  getSteppedInputValue,
  parseNumericValue,
  shouldBlockStepOnlyKey
} from './numberInputUtils'
import { useRepeatAction } from './composables/useRepeatAction'

interface Props {
  modelValue?: number | string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  stepOnly?: boolean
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
  stepOnly: false,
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

const { startRepeat, stopRepeat } = useRepeatAction()

const slots = useSlots()

const numberInputClasses = computed(() => {
  const classes = buildNumberInputClasses({
    size: props.size,
    variant: props.variant,
    disabled: props.disabled,
    readonly: props.readonly,
    focused: isFocused.value,
    controls: props.controls
  })
  if (slots.prefix || slots.suffix) classes.push('g-number-input--framed')
  return classes
})

const inputClasses = computed(() => buildNumberInputFieldClasses(props.controls, props.stepOnly))

// 格式化数值
const formatValue = (value: number | string | undefined): string =>
  formatNumericValue(value, props.precision)

// 解析数值
const parseValue = (value: string): number | undefined =>
  parseNumericValue(value, {
    min: props.min,
    max: props.max,
    precision: props.precision
  })

// 监听外部值变化
watch(
  () => props.modelValue,
  (newValue) => {
    inputValue.value = formatValue(newValue)
  },
  { immediate: true }
)

const resetInputValue = () => {
  inputValue.value = formatValue(props.modelValue)
}

// 事件处理
const handleInput = (event: Event) => {
  if (props.readonly || props.stepOnly) return resetInputValue()
  const target = event.target as HTMLInputElement
  inputValue.value = target.value

  const parsedValue = parseValue(target.value)
  emit('input', parsedValue)
}

const handleChange = (event: Event) => {
  if (props.readonly || props.stepOnly) return resetInputValue()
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
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    increment()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    decrement()
  } else if (props.stepOnly && shouldBlockStepOnlyKey(event)) {
    event.preventDefault()
  }
}

// 数值增减
const stepValue = (delta: number) => {
  if (props.disabled || props.readonly) return

  const formattedValue = getSteppedInputValue(inputValue.value, delta, {
    step: props.step || 1,
    min: props.min,
    max: props.max,
    precision: props.precision
  })
  if (formattedValue === undefined) return

  inputValue.value = formattedValue

  const parsedValue = parseValue(formattedValue)
  emit('update:modelValue', parsedValue)
  emit('change', parsedValue)
}

const increment = () => stepValue(props.step || 1)

const decrement = () => stepValue(-(props.step || 1))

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

<style scoped src="./GNumberInput.styles.css"></style>
