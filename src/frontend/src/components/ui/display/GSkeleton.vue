<template>
  <div :class="skeletonClasses">
    <!-- 头像骨架 -->
    <div v-if="avatar" class="g-skeleton__avatar">
      <div :class="avatarClasses"></div>
    </div>
    
    <!-- 内容骨架 -->
    <div class="g-skeleton__content">
      <!-- 标题骨架 -->
      <div v-if="title" class="g-skeleton__title">
        <div class="g-skeleton__line g-skeleton__line--title"></div>
      </div>
      
      <!-- 段落骨架 -->
      <div v-if="paragraph" class="g-skeleton__paragraph">
        <div
          v-for="(width, index) in paragraphLines"
          :key="index"
          class="g-skeleton__line"
          :style="{ width }"
        ></div>
      </div>
      
      <!-- 自定义内容 -->
      <div v-if="$slots.default" class="g-skeleton__custom">
        <slot></slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface SkeletonProps {
  loading?: boolean
  avatar?: boolean | { size?: 'small' | 'medium' | 'large'; shape?: 'circle' | 'square' }
  title?: boolean | { width?: string }
  paragraph?: boolean | { rows?: number; widths?: string[] }
  animated?: boolean
  size?: 'small' | 'medium' | 'large'
  direction?: 'horizontal' | 'vertical'
}

const props = withDefaults(defineProps<SkeletonProps>(), {
  loading: true,
  avatar: false,
  title: true,
  paragraph: true,
  animated: true,
  size: 'medium',
  direction: 'horizontal'
})

const skeletonClasses = computed(() => {
  return [
    'g-skeleton',
    `g-skeleton--${props.size}`,
    `g-skeleton--${props.direction}`,
    {
      'g-skeleton--animated': props.animated,
      'g-skeleton--with-avatar': props.avatar
    }
  ]
})

const avatarClasses = computed(() => {
  const avatarConfig = typeof props.avatar === 'object' ? props.avatar : {}
  const size = avatarConfig.size || 'medium'
  const shape = avatarConfig.shape || 'circle'
  
  return [
    'g-skeleton__avatar-placeholder',
    `g-skeleton__avatar-placeholder--${size}`,
    `g-skeleton__avatar-placeholder--${shape}`
  ]
})

const paragraphLines = computed(() => {
  if (!props.paragraph) return []
  
  const paragraphConfig = typeof props.paragraph === 'object' ? props.paragraph : {}
  const rows = paragraphConfig.rows || 3
  const widths = paragraphConfig.widths || []
  
  // 如果没有指定宽度，使用默认宽度模式
  if (widths.length === 0) {
    const defaultWidths = ['100%', '85%', '60%', '90%', '75%']
    return Array.from({ length: rows }, (_, index) => 
      defaultWidths[index % defaultWidths.length]
    )
  }
  
  // 使用指定宽度，不足的用默认宽度补充
  return Array.from({ length: rows }, (_, index) => 
    widths[index] || '100%'
  )
})
</script>

<style scoped>
.g-skeleton {
  @apply flex;
}

.g-skeleton--horizontal {
  @apply flex-row items-start;
}

.g-skeleton--vertical {
  @apply flex-col;
}

/* 尺寸变体 */
.g-skeleton--small {
  @apply gap-2;
}

.g-skeleton--medium {
  @apply gap-3;
}

.g-skeleton--large {
  @apply gap-4;
}

/* 头像骨架 */
.g-skeleton__avatar {
  @apply flex-shrink-0;
}

.g-skeleton__avatar-placeholder {
  @apply bg-gray-200 rounded;
}

.g-skeleton--animated .g-skeleton__avatar-placeholder {
  @apply animate-pulse;
}

/* 头像尺寸 */
.g-skeleton__avatar-placeholder--small {
  @apply w-8 h-8;
}

.g-skeleton__avatar-placeholder--medium {
  @apply w-10 h-10;
}

.g-skeleton__avatar-placeholder--large {
  @apply w-12 h-12;
}

/* 头像形状 */
.g-skeleton__avatar-placeholder--circle {
  @apply rounded-full;
}

.g-skeleton__avatar-placeholder--square {
  @apply rounded-md;
}

/* 内容骨架 */
.g-skeleton__content {
  @apply flex-1 min-w-0;
}

.g-skeleton--vertical .g-skeleton__content {
  @apply w-full;
}

/* 标题骨架 */
.g-skeleton__title {
  @apply mb-3;
}

.g-skeleton--small .g-skeleton__title {
  @apply mb-2;
}

.g-skeleton--large .g-skeleton__title {
  @apply mb-4;
}

/* 段落骨架 */
.g-skeleton__paragraph {
  @apply space-y-2;
}

.g-skeleton--small .g-skeleton__paragraph {
  @apply space-y-1;
}

.g-skeleton--large .g-skeleton__paragraph {
  @apply space-y-3;
}

/* 骨架线条 */
.g-skeleton__line {
  @apply bg-gray-200 rounded;
}

.g-skeleton--animated .g-skeleton__line {
  @apply animate-pulse;
}

.g-skeleton--small .g-skeleton__line {
  @apply h-3;
}

.g-skeleton--medium .g-skeleton__line {
  @apply h-4;
}

.g-skeleton--large .g-skeleton__line {
  @apply h-5;
}

/* 标题线条 */
.g-skeleton__line--title {
  @apply w-1/2;
}

.g-skeleton--small .g-skeleton__line--title {
  @apply h-4;
}

.g-skeleton--medium .g-skeleton__line--title {
  @apply h-5;
}

.g-skeleton--large .g-skeleton__line--title {
  @apply h-6;
}

/* 自定义内容 */
.g-skeleton__custom {
  @apply mt-3;
}

.g-skeleton--small .g-skeleton__custom {
  @apply mt-2;
}

.g-skeleton--large .g-skeleton__custom {
  @apply mt-4;
}

/* 动画效果 */
@keyframes g-skeleton-loading {
  0% {
    background-position: -200px 0;
  }
  100% {
    background-position: calc(200px + 100%) 0;
  }
}

.g-skeleton--animated .g-skeleton__line,
.g-skeleton--animated .g-skeleton__avatar-placeholder {
  background: linear-gradient(90deg, rgb(var(--c-gray-100)) 25%, rgb(var(--c-gray-200)) 50%, rgb(var(--c-gray-100)) 75%);
  background-size: 200px 100%;
  animation: g-skeleton-loading 1.5s infinite;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-skeleton__line,
  .g-skeleton__avatar-placeholder {
    @apply bg-gray-700;
  }
  
  .g-skeleton--animated .g-skeleton__line,
  .g-skeleton--animated .g-skeleton__avatar-placeholder {
    background: linear-gradient(90deg, rgb(var(--c-gray-700)) 25%, rgb(var(--c-gray-600)) 50%, rgb(var(--c-gray-700)) 75%);
    background-size: 200px 100%;
  }
}
</style>