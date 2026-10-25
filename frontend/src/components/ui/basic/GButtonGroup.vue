<template>
  <div :class="buttonGroupClasses" :style="buttonGroupStyle">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed, provide } from 'vue'

interface Props {
  /** 按钮组变体 */
  variant?: 'default' | 'toolbar' | 'segmented' | 'outlined'
  /** 尺寸 */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  /** 布局方向 */
  layout?: 'horizontal' | 'vertical'
  /** 是否显示分隔线 */
  separated?: boolean
  /** 是否只允许一个激活（互斥） */
  exclusive?: boolean
  /** 自定义间距 */
  spacing?: number
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'md',
  layout: 'horizontal',
  separated: true,
  exclusive: false,
  spacing: 0
})

// 向子组件提供按钮组配置
provide('buttonGroup', {
  variant: props.variant,
  size: props.size,
  layout: props.layout,
  separated: props.separated,
  exclusive: props.exclusive
})

const buttonGroupClasses = computed(() => {
  const classes = ['g-button-group']
  
  // 变体样式
  classes.push(`g-button-group--${props.variant}`)
  
  // 布局
  if (props.layout === 'vertical') {
    classes.push('g-button-group--vertical')
  } else {
    classes.push('g-button-group--horizontal')
  }
  
  // 尺寸
  classes.push(`g-button-group--${props.size}`)
  
  return classes
})

const buttonGroupStyle = computed(() => ({
  '--spacing': props.spacing > 0 ? `${props.spacing}px` : undefined
}))
</script>

<style scoped>
.g-button-group {
  @apply inline-flex;
}

/* 水平布局 */
.g-button-group--horizontal {
  @apply flex-row;
}

.g-button-group--vertical {
  @apply flex-col;
}

/* 变体样式 */
.g-button-group--default {
  @apply border border-gray-300 rounded-lg overflow-hidden bg-white shadow-sm;
}

.g-button-group--toolbar {
  @apply border border-gray-300 rounded-lg overflow-hidden bg-white shadow-sm;
  @apply hover:shadow-md hover:border-gray-400;
  @apply transition-all duration-200;
}

.g-button-group--segmented {
  @apply border border-gray-300 rounded-lg overflow-hidden bg-gray-50;
}

.g-button-group--outlined {
  @apply border border-gray-300 rounded-lg overflow-hidden bg-transparent;
}

/* 按钮间分隔线 - 水平布局 */
.g-button-group--horizontal :deep(.g-button:not(:last-child)) {
  @apply border-r border-gray-300;
}

.g-button-group--horizontal :deep(.g-button:first-child) {
  @apply rounded-r-none;
}

.g-button-group--horizontal :deep(.g-button:last-child) {
  @apply rounded-l-none;
}

.g-button-group--horizontal :deep(.g-button:not(:first-child):not(:last-child)) {
  @apply rounded-none;
}

/* 按钮间分隔线 - 垂直布局 */
.g-button-group--vertical :deep(.g-button:not(:last-child)) {
  @apply border-b border-gray-300;
}

.g-button-group--vertical :deep(.g-button:first-child) {
  @apply rounded-b-none;
}

.g-button-group--vertical :deep(.g-button:last-child) {
  @apply rounded-t-none;
}

.g-button-group--vertical :deep(.g-button:not(:first-child):not(:last-child)) {
  @apply rounded-none;
}

/* 悬停效果 */
.g-button-group--toolbar:hover :deep(.g-button) {
  @apply border-gray-400;
}

.g-button-group--default:hover :deep(.g-button) {
  @apply border-gray-400;
}

/* 尺寸变体 */
.g-button-group--xs {
  @apply text-xs;
}

.g-button-group--sm {
  @apply text-sm;
}

.g-button-group--md {
  @apply text-base;
}

.g-button-group--lg {
  @apply text-lg;
}

.g-button-group--xl {
  @apply text-xl;
}

/* 自定义间距支持 */
.g-button-group[style*="--spacing"] :deep(.g-button:not(:last-child)) {
  margin-right: var(--spacing);
  border-right: none;
}

.g-button-group--vertical[style*="--spacing"] :deep(.g-button:not(:last-child)) {
  margin-right: 0;
  margin-bottom: var(--spacing);
  border-bottom: none;
}
</style>