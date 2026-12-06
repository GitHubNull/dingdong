<template>
  <Transition name="g-loading" appear>
    <div
      v-if="visible"
      :class="loadingClasses"
    >
      <!-- 背景遮罩 -->
      <div v-if="overlay" class="g-loading__overlay"></div>
      
      <!-- 加载内容 -->
      <div class="g-loading__content">
        <!-- 加载器 -->
        <div class="g-loading__spinner">
          <GSpinner
            :size="spinnerSize"
            :type="spinnerType"
            :color="spinnerColor"
          />
        </div>
        
        <!-- 加载文本 -->
        <div v-if="text" class="g-loading__text">
          {{ text }}
        </div>
        
        <!-- 自定义内容 -->
        <div v-if="$slots.default" class="g-loading__custom">
          <slot></slot>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, watch, ref } from 'vue'
import GSpinner from './GSpinner.vue'

export interface LoadingProps {
  modelValue?: boolean
  text?: string
  overlay?: boolean
  lock?: boolean
  size?: 'small' | 'medium' | 'large'
  spinnerType?: 'circle' | 'dots' | 'bars' | 'pulse'
  spinnerSize?: string | number
  spinnerColor?: string
  background?: string
  customClass?: string
  zIndex?: number
}

const props = withDefaults(defineProps<LoadingProps>(), {
  modelValue: true,
  overlay: true,
  lock: false,
  size: 'medium',
  spinnerType: 'circle',
  background: 'rgba(255, 255, 255, 0.9)',
  zIndex: 4000
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = ref(props.modelValue)

watch(() => props.modelValue, (newVal) => {
  visible.value = newVal
})

const loadingClasses = computed(() => {
  const classes = [
    'g-loading',
    `g-loading--${props.size}`,
    {
      'g-loading--overlay': props.overlay,
      'g-loading--lock': props.lock
    }
  ]
  
  if (props.customClass) {
    classes.push(props.customClass)
  }
  
  return classes
})

const spinnerSize = computed(() => {
  if (props.spinnerSize) {
    return props.spinnerSize
  }
  
  const sizeMap = {
    small: 24,
    medium: 32,
    large: 48
  }
  
  return sizeMap[props.size]
})

const spinnerColor = computed(() => {
  return props.spinnerColor || 'rgb(var(--c-blue-500))'
})

// 隐藏加载
const hide = () => {
  visible.value = false
  emit('update:modelValue', false)
}

// 显示加载
const show = () => {
  visible.value = true
  emit('update:modelValue', true)
}

// 暴露方法
defineExpose({
  hide,
  show
})
</script>

<style scoped>
.g-loading {
  @apply relative;
}

.g-loading--overlay {
  @apply fixed inset-0 flex items-center justify-center;
  z-index: v-bind('props.zIndex');
}

.g-loading--lock {
  pointer-events: all;
}

.g-loading__overlay {
  @apply absolute inset-0;
  background: v-bind('props.background');
  backdrop-filter: blur(2px);
}

.g-loading__content {
  @apply relative z-10 flex flex-col items-center justify-center;
}

.g-loading--small .g-loading__content {
  @apply gap-2;
}

.g-loading--medium .g-loading__content {
  @apply gap-3;
}

.g-loading--large .g-loading__content {
  @apply gap-4;
}

.g-loading__spinner {
  @apply flex items-center justify-center;
}

.g-loading__text {
  @apply text-center text-gray-600;
}

.g-loading--small .g-loading__text {
  @apply text-xs;
}

.g-loading--medium .g-loading__text {
  @apply text-sm;
}

.g-loading--large .g-loading__text {
  @apply text-base;
}

.g-loading__custom {
  @apply text-center;
}

/* 内联加载样式 */
.g-loading:not(.g-loading--overlay) {
  @apply flex items-center justify-center p-4;
}

/* 动画 */
.g-loading-enter-active,
.g-loading-leave-active {
  @apply transition-opacity duration-300;
}

.g-loading-enter-from,
.g-loading-leave-to {
  @apply opacity-0;
}

/* 暗色模式支持 */
@media (prefers-color-scheme: dark) {
  .g-loading__text {
    @apply text-gray-300;
  }
  
  /* 暗色模式下的背景 */
  .g-loading--overlay .g-loading__overlay {
    background: rgba(0, 0, 0, 0.8);
  }
}
</style>