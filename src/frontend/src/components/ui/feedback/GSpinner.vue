<template>
  <div
    :class="spinnerClasses"
    :style="spinnerStyle"
    role="status"
    :aria-label="t('ui.spinner.loading')"
  >
    <!-- 圆圈加载器 -->
    <svg
      v-if="type === 'circle'"
      :width="size"
      :height="size"
      viewBox="0 0 50 50"
      class="g-spinner__svg"
    >
      <circle
        class="g-spinner__circle-bg"
        cx="25"
        cy="25"
        r="20"
        fill="none"
        :stroke="bgColor"
        stroke-width="4"
      />
      <circle
        class="g-spinner__circle"
        cx="25"
        cy="25"
        r="20"
        fill="none"
        :stroke="color"
        stroke-width="4"
        stroke-linecap="round"
        stroke-dasharray="31.416"
        stroke-dashoffset="31.416"
      />
    </svg>
    
    <!-- 点状加载器 -->
    <div v-else-if="type === 'dots'" class="g-spinner__dots">
      <div
        v-for="i in 3"
        :key="i"
        class="g-spinner__dot"
        :style="{ backgroundColor: color, animationDelay: `${(i - 1) * 0.1}s` }"
      ></div>
    </div>
    
    <!-- 条状加载器 -->
    <div v-else-if="type === 'bars'" class="g-spinner__bars">
      <div
        v-for="i in 5"
        :key="i"
        class="g-spinner__bar"
        :style="{ backgroundColor: color, animationDelay: `${(i - 1) * 0.1}s` }"
      ></div>
    </div>
    
    <!-- 脉冲加载器 -->
    <div
      v-else-if="type === 'pulse'"
      class="g-spinner__pulse"
      :style="{ backgroundColor: color }"
    ></div>
    
    <!-- 自定义内容 -->
    <slot v-else></slot>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

export interface SpinnerProps {
  type?: 'circle' | 'dots' | 'bars' | 'pulse'
  size?: string | number
  color?: string
  bgColor?: string
  speed?: 'slow' | 'normal' | 'fast'
  customClass?: string
}

const { t } = useI18n()

const props = withDefaults(defineProps<SpinnerProps>(), {
  type: 'circle',
  size: 32,
  color: 'rgb(var(--c-blue-500))',
  bgColor: 'rgb(var(--c-gray-100))',
  speed: 'normal'
})

const spinnerClasses = computed(() => {
  const classes = [
    'g-spinner',
    `g-spinner--${props.type}`,
    `g-spinner--${props.speed}`
  ]
  
  if (props.customClass) {
    classes.push(props.customClass)
  }
  
  return classes
})

const spinnerStyle = computed(() => {
  const size = typeof props.size === 'number' ? `${props.size}px` : props.size
  
  return {
    width: size,
    height: size
  }
})

const size = computed(() => {
  return typeof props.size === 'number' ? props.size : parseInt(props.size)
})
</script>

<style scoped>
.g-spinner {
  @apply inline-block;
}

/* 圆圈加载器 */
.g-spinner--circle .g-spinner__svg {
  @apply animate-spin;
}

.g-spinner--circle.g-spinner--slow .g-spinner__svg {
  animation-duration: 2s;
}

.g-spinner--circle.g-spinner--fast .g-spinner__svg {
  animation-duration: 0.8s;
}

.g-spinner__circle-bg {
  opacity: 0.2;
}

.g-spinner__circle {
  animation: g-spinner-circle 1.5s ease-in-out infinite;
}

@keyframes g-spinner-circle {
  0% {
    stroke-dasharray: 1, 150;
    stroke-dashoffset: 0;
  }
  50% {
    stroke-dasharray: 90, 150;
    stroke-dashoffset: -35;
  }
  100% {
    stroke-dasharray: 90, 150;
    stroke-dashoffset: -124;
  }
}

/* 点状加载器 */
.g-spinner__dots {
  @apply flex items-center justify-center gap-1;
}

.g-spinner__dot {
  @apply rounded-full;
  width: 20%;
  height: 20%;
  animation: g-spinner-dots 1.4s ease-in-out infinite both;
}

.g-spinner--slow .g-spinner__dot {
  animation-duration: 2s;
}

.g-spinner--fast .g-spinner__dot {
  animation-duration: 1s;
}

@keyframes g-spinner-dots {
  0%, 80%, 100% {
    transform: scale(0);
    opacity: 0.5;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

/* 条状加载器 */
.g-spinner__bars {
  @apply flex items-end justify-center gap-1 h-full;
}

.g-spinner__bar {
  @apply rounded-sm;
  width: 15%;
  animation: g-spinner-bars 1.2s ease-in-out infinite;
}

.g-spinner--slow .g-spinner__bar {
  animation-duration: 1.8s;
}

.g-spinner--fast .g-spinner__bar {
  animation-duration: 0.8s;
}

@keyframes g-spinner-bars {
  0%, 40%, 100% {
    height: 20%;
    opacity: 0.5;
  }
  20% {
    height: 100%;
    opacity: 1;
  }
}

/* 脉冲加载器 */
.g-spinner__pulse {
  @apply rounded-full w-full h-full;
  animation: g-spinner-pulse 1.5s ease-in-out infinite;
}

.g-spinner--slow .g-spinner__pulse {
  animation-duration: 2.5s;
}

.g-spinner--fast .g-spinner__pulse {
  animation-duration: 1s;
}

@keyframes g-spinner-pulse {
  0% {
    transform: scale(0);
    opacity: 1;
  }
  100% {
    transform: scale(1);
    opacity: 0;
  }
}

/* 响应式大小 */
.g-spinner--small {
  @apply w-4 h-4;
}

.g-spinner--medium {
  @apply w-8 h-8;
}

.g-spinner--large {
  @apply w-12 h-12;
}
</style>