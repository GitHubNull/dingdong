<template>
  <label :class="wrapperClasses">
    <input
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      class="sr-only"
      @change="handleChange"
    />
    
    <div :class="switchClasses">
      <div :class="thumbClasses">
        <!-- Loading icon -->
        <DdLoader
          v-if="loading"
          :size="iconSize"
          class="g-switch__loading-icon"
        />

        <!-- Check/Cross icons -->
        <template v-else-if="checkedIcon || uncheckedIcon">
          <component
            :is="switchIcon"
            v-if="switchIcon"
            :size="iconSize"
            class="g-switch__icon"
          />
        </template>
      </div>
    </div>
    
    <span v-if="$slots.default" class="g-switch__label">
      <slot></slot>
    </span>
  </label>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DdLoader } from '@/components/ui/icon/ddCompatIcons'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

interface Props {
  modelValue: boolean
  disabled?: boolean
  loading?: boolean
  size?: 'small' | 'medium' | 'large'
  checkedIcon?: string
  uncheckedIcon?: string
  checkedColor?: string
  uncheckedColor?: string
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  loading: false,
  size: 'medium'
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

const wrapperClasses = computed(() => {
  const baseClasses = [
    'g-switch-wrapper',
    'inline-flex items-center gap-2 cursor-pointer'
  ]

  if (props.disabled) {
    baseClasses.push('cursor-not-allowed opacity-50')
  }

  return baseClasses.join(' ')
})

const switchClasses = computed(() => {
  const baseClasses = [
    'g-switch',
    'inline-flex items-center rounded-full p-0.5 transition-colors duration-200'
  ]

  // Size classes
  const sizeClasses = {
    small: 'w-8 h-4',
    medium: 'w-10 h-5',
    large: 'w-12 h-6'
  }

  // State classes
  if (props.modelValue) {
    if (props.checkedColor) {
      baseClasses.push(`bg-[${props.checkedColor}]`)
    } else {
      baseClasses.push('bg-primary-500')
    }
  } else {
    if (props.uncheckedColor) {
      baseClasses.push(`bg-[${props.uncheckedColor}]`)
    } else {
      baseClasses.push('bg-gray-300')
    }
  }

  if (props.disabled) {
    baseClasses.push('opacity-50')
  } else {
    baseClasses.push('focus-within:ring-2 focus-within:ring-primary-500 focus-within:ring-opacity-20')
  }

  return [
    ...baseClasses,
    sizeClasses[props.size]
  ].join(' ')
})

const thumbClasses = computed(() => {
  const baseClasses = [
    'g-switch__thumb',
    'bg-white rounded-full shadow ring-1 ring-black/5 transition-transform duration-200 flex shrink-0 items-center justify-center'
  ]

  // Size classes
  const sizeClasses = {
    small: 'w-3 h-3',
    medium: 'w-4 h-4',
    large: 'w-5 h-5'
  }

  // 滑轨已用 p-0.5 留出内边距，位移量 = 轨道宽 - 内边距 - 圆点宽
  const positionClasses = {
    small: props.modelValue ? 'translate-x-4' : 'translate-x-0',
    medium: props.modelValue ? 'translate-x-5' : 'translate-x-0',
    large: props.modelValue ? 'translate-x-6' : 'translate-x-0'
  }

  return [
    ...baseClasses,
    sizeClasses[props.size],
    positionClasses[props.size]
  ].join(' ')
})

const iconSize = computed(() => (props.size === 'small' ? '10' : '12'))

const switchIcon = computed<Component | null>(() => {
  return resolveFasIcon(props.modelValue ? props.checkedIcon : props.uncheckedIcon)
})

const handleChange = (event: Event) => {
  if (props.disabled || props.loading) return
  
  const checked = (event.target as HTMLInputElement).checked
  emit('update:modelValue', checked)
  emit('change', checked)
}
</script>

<style scoped>
.g-switch__label {
  @apply text-sm text-gray-700 select-none;
}

.g-switch__icon {
  @apply text-xs text-gray-600;
}

.g-switch__loading {
  @apply text-xs text-gray-400;
}
</style>