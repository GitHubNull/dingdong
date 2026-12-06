<template>
  <div class="g-toolbar" :class="toolbarClasses" :style="toolbarStyle">
    <!-- 左侧区域 -->
    <div class="toolbar-section toolbar-left" v-if="$slots.left">
      <slot name="left" />
    </div>
    
    <!-- 中心区域 -->
    <div class="toolbar-section toolbar-center" v-if="$slots.center">
      <slot name="center" />
    </div>
    
    <!-- 右侧区域 -->
    <div class="toolbar-section toolbar-right" v-if="$slots.right">
      <slot name="right" />
    </div>
    
    <!-- 默认插槽内容 -->
    <div class="toolbar-section toolbar-content" v-if="$slots.default">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 工具栏变体 */
  variant?: 'default' | 'compact' | 'dense' | 'spacious'
  /** 背景样式 */
  background?: 'light' | 'dark' | 'transparent' | 'primary'
  /** 高度 */
  height?: number | string
  /** 是否显示边框 */
  bordered?: boolean
  /** 是否显示阴影 */
  shadow?: boolean
  /** 主要区域之间的间距 */
  gap?: number
  /** 按钮之间的间距 */
  buttonSpacing?: number
  /** 内边距 */
  padding?: number | string
  /** 是否固定定位 */
  sticky?: boolean
  /** 固定位置 */
  position?: 'top' | 'bottom'
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  background: 'light',
  height: 'auto',
  bordered: true,
  shadow: false,
  gap: 16,
  buttonSpacing: 8,
  padding: '12px 16px',
  sticky: false,
  position: 'top'
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const toolbarClasses = computed(() => {
  const classes = ['g-toolbar']
  
  // 变体样式
  classes.push(`g-toolbar--${props.variant}`)
  
  // 背景样式
  classes.push(`g-toolbar--${props.background}`)
  
  // 边框
  if (props.bordered) {
    classes.push('g-toolbar--bordered')
  }
  
  // 阴影
  if (props.shadow) {
    classes.push('g-toolbar--shadow')
  }
  
  // 固定定位
  if (props.sticky) {
    classes.push('g-toolbar--sticky')
    classes.push(`g-toolbar--${props.position}`)
  }
  
  return classes
})

const toolbarStyle = computed(() => ({
  height: formatSize(props.height),
  padding: formatSize(props.padding),
  gap: props.gap > 0 ? `${props.gap}px` : undefined,
  '--button-spacing': `${props.buttonSpacing}px`
}))
</script>

<style scoped>
.g-toolbar {
  @apply flex items-center justify-between w-full;
}

/* 变体样式 */
.g-toolbar--default {
  @apply min-h-12;
}

.g-toolbar--compact {
  @apply min-h-10;
}

.g-toolbar--dense {
  @apply min-h-8;
}

.g-toolbar--spacious {
  @apply min-h-16;
}

/* 背景样式 */
.g-toolbar--light {
  @apply bg-gray-50 text-gray-900 border-b border-gray-200;
}

.g-toolbar--dark {
  @apply bg-gray-800 text-on-accent;
}

.g-toolbar--transparent {
  @apply bg-transparent;
}

.g-toolbar--primary {
  @apply bg-blue-600 text-on-accent;
}

/* 边框 */
.g-toolbar--bordered {
  @apply border-b border-gray-200;
}

.g-toolbar--dark.g-toolbar--bordered {
  @apply border-gray-700;
}

/* 阴影 */
.g-toolbar--shadow {
  @apply shadow-sm;
}

/* 固定定位 */
.g-toolbar--sticky {
  @apply sticky z-10;
}

.g-toolbar--top {
  @apply top-0;
}

.g-toolbar--bottom {
  @apply bottom-0;
}

/* 区域样式 */
.toolbar-section {
  @apply flex items-center;
}

.toolbar-left {
  @apply flex-shrink-0;
}

.toolbar-center {
  @apply flex-1 justify-center max-w-md mx-auto;
}

.toolbar-right {
  @apply flex-shrink-0 ml-auto;
}

.toolbar-content {
  @apply flex-1;
}

/* 子元素间距 - 使用CSS变量控制 */
.toolbar-section > :deep(*:not(:last-child)) {
  margin-right: var(--button-spacing, 8px);
}

.toolbar-section > :deep(.g-button:not(:last-child)) {
  margin-right: var(--button-spacing, 8px);
}

/* 按钮组容器间距 */
.toolbar-section > :deep(.button-group:not(:last-child)) {
  margin-right: calc(var(--button-spacing, 8px) * 2);
}

/* 分隔符样式 */
.toolbar-section > :deep(.toolbar-separator) {
  @apply h-6 w-px bg-gray-300 mx-2;
}

.g-toolbar--dark .toolbar-section > :deep(.toolbar-separator) {
  @apply bg-gray-600;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .toolbar-center {
    @apply hidden;
  }
  
  .g-toolbar {
    @apply justify-between;
  }
}

@media (max-width: 480px) {
  .g-toolbar {
    @apply gap-1;
  }
  
  .toolbar-section > :deep(*:not(:last-child)) {
    @apply mr-1;
  }
}
</style>