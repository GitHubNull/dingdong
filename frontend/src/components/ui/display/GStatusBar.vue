<template>
  <div class="g-status-bar" :class="statusBarClasses" :style="statusBarStyle">
    <!-- 左侧状态信息 -->
    <div class="status-section status-left" v-if="$slots.left">
      <slot name="left" />
    </div>
    
    <!-- 中心状态信息 -->
    <div class="status-section status-center" v-if="$slots.center">
      <slot name="center" />
    </div>
    
    <!-- 右侧状态信息 -->
    <div class="status-section status-right" v-if="$slots.right">
      <slot name="right" />
    </div>
    
    <!-- 默认插槽内容 -->
    <div class="status-section status-content" v-if="$slots.default">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 状态栏变体 */
  variant?: 'default' | 'compact' | 'minimal'
  /** 背景样式 */
  background?: 'light' | 'dark' | 'primary' | 'success' | 'warning' | 'danger'
  /** 高度 */
  height?: number | string
  /** 是否显示边框 */
  bordered?: boolean
  /** 间距大小 */
  gap?: number
  /** 内边距 */
  padding?: number | string
  /** 是否固定定位 */
  sticky?: boolean
  /** 字体大小 */
  fontSize?: 'xs' | 'sm' | 'base'
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  background: 'light',
  height: 'auto',
  bordered: true,
  gap: 12,
  padding: '8px 16px',
  sticky: false,
  fontSize: 'sm'
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const statusBarClasses = computed(() => {
  const classes = ['g-status-bar']
  
  // 变体样式
  classes.push(`g-status-bar--${props.variant}`)
  
  // 背景样式
  classes.push(`g-status-bar--${props.background}`)
  
  // 字体大小
  classes.push(`g-status-bar--${props.fontSize}`)
  
  // 边框
  if (props.bordered) {
    classes.push('g-status-bar--bordered')
  }
  
  // 固定定位
  if (props.sticky) {
    classes.push('g-status-bar--sticky')
  }
  
  return classes
})

const statusBarStyle = computed(() => ({
  height: formatSize(props.height),
  padding: formatSize(props.padding),
  gap: props.gap > 0 ? `${props.gap}px` : undefined
}))
</script>

<style scoped>
.g-status-bar {
  @apply flex items-center justify-between w-full;
}

/* 变体样式 */
.g-status-bar--default {
  @apply min-h-8;
}

.g-status-bar--compact {
  @apply min-h-6;
}

.g-status-bar--minimal {
  @apply min-h-5;
}

/* 背景样式 */
.g-status-bar--light {
  @apply bg-gray-100 text-gray-700;
}

.g-status-bar--dark {
  @apply bg-gray-800 text-gray-200;
}

.g-status-bar--primary {
  @apply bg-blue-50 text-blue-700;
}

.g-status-bar--success {
  @apply bg-green-50 text-green-700;
}

.g-status-bar--warning {
  @apply bg-yellow-50 text-yellow-700;
}

.g-status-bar--danger {
  @apply bg-red-50 text-red-700;
}

/* 字体大小 */
.g-status-bar--xs {
  @apply text-xs;
}

.g-status-bar--sm {
  @apply text-sm;
}

.g-status-bar--base {
  @apply text-base;
}

/* 边框 */
.g-status-bar--bordered {
  @apply border-t border-gray-200;
}

.g-status-bar--dark.g-status-bar--bordered {
  @apply border-gray-700;
}

/* 固定定位 */
.g-status-bar--sticky {
  @apply sticky bottom-0 z-10;
}

/* 区域样式 */
.status-section {
  @apply flex items-center;
}

.status-left {
  @apply flex-shrink-0;
}

.status-center {
  @apply flex-1 justify-center;
}

.status-right {
  @apply flex-shrink-0;
}

.status-content {
  @apply flex-1;
}

/* 子元素间距 */
.status-section > :deep(*:not(:last-child)) {
  @apply mr-3;
}

.status-section > :deep(.status-item) {
  @apply flex items-center;
}

/* 分隔符样式 */
.status-section > :deep(.status-separator) {
  @apply h-4 w-px bg-gray-300 mx-2;
}

.g-status-bar--dark .status-section > :deep(.status-separator) {
  @apply bg-gray-600;
}

/* 状态指示器 */
.status-section > :deep(.status-indicator) {
  @apply inline-flex items-center;
}

.status-section > :deep(.status-indicator .indicator-dot) {
  @apply w-2 h-2 rounded-full mr-2;
}

.status-section > :deep(.status-indicator .indicator-dot.active) {
  @apply bg-green-500;
}

.status-section > :deep(.status-indicator .indicator-dot.inactive) {
  @apply bg-red-500;
}

.status-section > :deep(.status-indicator .indicator-dot.warning) {
  @apply bg-yellow-500;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .status-center {
    @apply hidden;
  }
  
  .g-status-bar {
    @apply text-xs;
  }
}

@media (max-width: 480px) {
  .status-section > :deep(*:not(:last-child)) {
    @apply mr-2;
  }
  
  .g-status-bar {
    @apply gap-2;
  }
}
</style>