<template>
  <div class="g-progress">
    <div v-if="showInfo" class="g-progress__info">
      <span class="g-progress__text">
        <slot name="format" :percent="percent">
          {{ percent }}%
        </slot>
      </span>
    </div>
    
    <div :class="progressClasses">
      <div 
        class="g-progress__bar"
        :style="progressStyle"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  percent: number
  size?: 'small' | 'medium' | 'large'
  status?: 'normal' | 'success' | 'warning' | 'danger'
  showInfo?: boolean
  strokeWidth?: number
  strokeColor?: string
}

const props = withDefaults(defineProps<Props>(), {
  percent: 0,
  size: 'medium',
  status: 'normal',
  showInfo: true,
  strokeWidth: 8
})

const progressClasses = computed(() => {
  const baseClasses = [
    'g-progress__track',
    'bg-gray-200 rounded-full overflow-hidden'
  ]

  // Size classes
  const sizeClasses = {
    small: 'h-1',
    medium: 'h-2',
    large: 'h-3'
  }

  if (props.strokeWidth) {
    baseClasses.push(`h-[${props.strokeWidth}px]`)
  } else {
    baseClasses.push(sizeClasses[props.size])
  }

  return baseClasses.join(' ')
})

const progressStyle = computed(() => {
  const safePercent = Math.max(0, Math.min(100, props.percent))
  
  // Status colors
  const statusColors = {
    normal: props.strokeColor || 'rgb(var(--c-blue-500))',
    success: 'rgb(var(--c-green-500))',
    warning: 'rgb(var(--c-amber-500))',
    danger: 'rgb(var(--c-red-500))'
  }

  return {
    width: `${safePercent}%`,
    backgroundColor: statusColors[props.status],
    transition: 'width 0.3s ease'
  }
})
</script>

<style scoped>
.g-progress {
  @apply flex items-center gap-3;
}

.g-progress__info {
  @apply flex-shrink-0;
}

.g-progress__text {
  @apply text-sm text-gray-600 font-medium;
}

.g-progress__track {
  @apply flex-1 relative;
}

.g-progress__bar {
  @apply h-full rounded-full;
}
</style>