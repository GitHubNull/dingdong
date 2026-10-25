<template>
  <button
    :class="buttonClasses"
    :disabled="disabled || loading"
    :title="iconOnly ? (title || ariaLabelFallback) : title"
    :aria-label="iconOnly ? (title || ariaLabelFallback) : undefined"
    @click="handleClick"
  >
    <span v-if="loading" class="g-button__loading">
      <i class="loading-spinner"></i>
    </span>

    <!-- 垂直布局: 图标在上，文字在下 -->
    <template v-if="layout === 'vertical' && !loading">
      <span v-if="iconComponent" class="g-button__icon-vertical">
        <component :is="iconComponent" :size="iconSize" />
      </span>
      <span v-if="!iconOnly" class="g-button__text-vertical">
        <slot />
      </span>
    </template>

    <!-- 水平布局: 图标在左，文字在右 -->
    <template v-else-if="!loading">
      <span v-if="iconComponent" class="g-button__icon">
        <component :is="iconComponent" :size="iconSize" />
      </span>
      <span v-if="!iconOnly" class="g-button__text">
        <slot />
      </span>
    </template>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

interface Props {
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'toolbar' | 'action' | 'icon'
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  layout?: 'horizontal' | 'vertical'
  disabled?: boolean
  loading?: boolean
  icon?: string
  iconOnly?: boolean
  title?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  layout: 'horizontal',
  disabled: false,
  loading: false,
  iconOnly: false,
  title: undefined
})

// icon 字符串（'fas fa-xxx' 或短名 'xxx'）→ Remix Icon 组件
const iconComponent = computed<Component | null>(() => {
  return resolveFasIcon(props.icon)
})

const iconSize = computed(() => {
  const sizeMap: Record<string, string> = {
    xs: '12',
    sm: '14',
    md: '16',
    lg: '18',
    xl: '20'
  }
  return sizeMap[props.size] ?? '16'
})

// iconOnly 模式下用 title（或图标名）补齐 title/aria-label
const ariaLabelFallback = computed(() => {
  return props.title || props.icon || '按钮'
})

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

const buttonClasses = computed(() => {
  const baseClasses = [
    'g-button', // 添加统一的CSS类名用于分组样式
    'inline-flex justify-center border-0 rounded-lg font-medium cursor-pointer transition-all duration-200 ease-in-out outline-none',
    'focus:ring-2 focus:ring-offset-1'
  ]
  
  // 布局相关的类
  if (props.layout === 'vertical') {
    baseClasses.push('flex-col items-center gap-1')
  } else {
    baseClasses.push('items-center gap-2')
  }

  // Size classes - 根据布局和iconOnly调整
  const sizeClasses = {
    xs: (() => {
      if (props.iconOnly) return 'p-1'
      if (props.layout === 'vertical') return 'px-2 py-1 text-xs'
      return 'px-2 py-1 text-xs'
    })(),
    sm: (() => {
      if (props.iconOnly) return 'p-1.5'
      if (props.layout === 'vertical') return 'px-3 py-1.5 text-xs'
      return 'px-3 py-1.5 text-sm'
    })(),
    md: (() => {
      if (props.iconOnly) return 'p-2'
      if (props.layout === 'vertical') return 'px-4 py-2 text-sm'
      return 'px-4 py-2 text-base'
    })(),
    lg: (() => {
      if (props.iconOnly) return 'p-2.5'
      if (props.layout === 'vertical') return 'px-5 py-3 text-base'
      return 'px-5 py-2.5 text-lg'
    })(),
    xl: (() => {
      if (props.iconOnly) return 'p-3'
      if (props.layout === 'vertical') return 'px-6 py-4 text-lg'
      return 'px-6 py-3 text-xl'
    })()
  }

  // Variant classes
  const variantClasses = {
    primary: 'bg-primary-500 text-white hover:bg-primary-600 focus:ring-primary-500',
    secondary: 'bg-gray-500 text-white hover:bg-gray-600 focus:ring-gray-500',
    success: 'bg-success-500 text-white hover:bg-success-600 focus:ring-success-500',
    warning: 'bg-warning-500 text-white hover:bg-warning-600 focus:ring-warning-500',
    danger: 'bg-danger-500 text-white hover:bg-danger-600 focus:ring-danger-500',
    info: 'bg-cyan-500 text-white hover:bg-cyan-600 focus:ring-cyan-500',
    toolbar: 'bg-white text-gray-600 border border-gray-300 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300 focus:ring-blue-500 shadow-sm',
    action: 'bg-gray-100 text-gray-600 hover:bg-gray-200 focus:ring-primary-500',
    icon: 'bg-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-100 focus:ring-primary-500'
  }

  // State classes
  const stateClasses = []
  if (props.disabled || props.loading) {
    stateClasses.push('opacity-50 cursor-not-allowed hover:bg-current')
  }

  return [
    ...baseClasses,
    sizeClasses[props.size],
    variantClasses[props.variant],
    ...stateClasses
  ].join(' ')
})

const handleClick = (event: MouseEvent) => {
  if (!props.disabled && !props.loading) {
    emit('click', event)
  }
}
</script>

<style scoped>
.loading-spinner {
  width: 1rem;
  height: 1rem;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 工具栏按钮的激活状态 */
.g-button.active {
  @apply bg-blue-100 text-blue-700 border-blue-400;
}

/* 工具栏按钮的激活状态悬停效果 */
.g-button.active:hover {
  @apply bg-blue-200 text-blue-800 border-blue-500;
}

/* 垂直布局样式 */
.g-button__icon-vertical {
  @apply flex items-center justify-center text-lg;
}

.g-button__text-vertical {
  @apply text-center leading-tight;
}

/* 确保垂直布局的按钮有合适的最小宽度 */
.g-button.flex-col {
  @apply min-w-12;
}

/* 不同尺寸的最小宽度 */
.g-button.flex-col.text-xs {
  @apply min-w-10;
}

.g-button.flex-col.text-sm {
  @apply min-w-12;
}

.g-button.flex-col.text-base {
  @apply min-w-14;
}

.g-button.flex-col.text-lg {
  @apply min-w-16;
}
</style>