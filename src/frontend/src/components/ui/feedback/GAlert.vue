<template>
  <Transition
    name="g-alert"
    appear
    @enter="onEnter"
    @leave="onLeave"
  >
    <div
      v-if="visible"
      :class="alertClasses"
      role="alert"
      :aria-live="type === 'error' ? 'assertive' : 'polite'"
    >
      <!-- 图标 -->
      <div v-if="showIcon" class="g-alert__icon">
        <component :is="alertIcon" size="16" />
      </div>
      
      <!-- 内容区域 -->
      <div class="g-alert__content">
        <!-- 标题 -->
        <div v-if="title" class="g-alert__title">
          {{ title }}
        </div>
        
        <!-- 描述 -->
        <div class="g-alert__description">
          <slot>{{ description }}</slot>
        </div>
        
        <!-- 操作按钮 -->
        <div v-if="$slots.action" class="g-alert__action">
          <slot name="action"></slot>
        </div>
      </div>
      
      <!-- 关闭按钮 -->
      <button
        v-if="closable"
        class="g-alert__close"
        @click="handleClose"
        :aria-label="displayCloseText"
      >
        <DdClose size="14" />
      </button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import { feedbackIconMap } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface AlertProps {
  type?: 'success' | 'info' | 'warning' | 'error'
  title?: string
  description?: string
  closable?: boolean
  showIcon?: boolean
  center?: boolean
  banner?: boolean
  closeText?: string
  closeIcon?: string
  modelValue?: boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<AlertProps>(), {
  type: 'info',
  closable: false,
  showIcon: true,
  center: false,
  banner: false,
  closeText: undefined,
  closeIcon: 'fas fa-times',
  modelValue: true
})

const emit = defineEmits<{
  close: []
  'update:modelValue': [value: boolean]
}>()

const visible = ref(props.modelValue)

watch(() => props.modelValue, (newVal) => {
  visible.value = newVal
})

const alertClasses = computed(() => {
  const classes = [
    'g-alert',
    `g-alert--${props.type}`,
    {
      'g-alert--center': props.center,
      'g-alert--banner': props.banner,
      'g-alert--with-icon': props.showIcon,
      'g-alert--closable': props.closable
    }
  ]
  
  return classes
})

const alertIcon = computed<Component>(() => {
  return feedbackIconMap[props.type] ?? feedbackIconMap.info
})

const handleClose = () => {
  visible.value = false
  emit('update:modelValue', false)
  emit('close')
}

const displayCloseText = computed(() => props.closeText || t('ui.alert.close'))

const onEnter = () => {
  // 入场动画完成
}

const onLeave = () => {
  // 离场动画完成
}
</script>

<style scoped>
.g-alert {
  @apply relative flex items-start p-4 rounded-lg border transition-all duration-200;
}

/* 类型样式 */
.g-alert--success {
  @apply bg-green-50 border-green-200 text-green-800;
}

.g-alert--info {
  @apply bg-blue-50 border-blue-200 text-blue-800;
}

.g-alert--warning {
  @apply bg-yellow-50 border-yellow-200 text-yellow-800;
}

.g-alert--error {
  @apply bg-red-50 border-red-200 text-red-800;
}

/* 布局样式 */
.g-alert--center {
  @apply justify-center text-center;
}

.g-alert--banner {
  @apply rounded-none border-l-0 border-r-0;
}

.g-alert--with-icon {
  @apply pl-12;
}

.g-alert--closable {
  @apply pr-12;
}

/* 图标 */
.g-alert__icon {
  @apply absolute left-4 top-4 flex-shrink-0;
}

.g-alert--success .g-alert__icon {
  @apply text-green-500;
}

.g-alert--info .g-alert__icon {
  @apply text-blue-500;
}

.g-alert--warning .g-alert__icon {
  @apply text-yellow-500;
}

.g-alert--error .g-alert__icon {
  @apply text-red-500;
}

/* 内容 */
.g-alert__content {
  @apply flex-1 min-w-0;
}

.g-alert__title {
  @apply font-medium text-sm mb-1;
}

.g-alert__description {
  @apply text-sm leading-5;
}

.g-alert__action {
  @apply mt-3 flex gap-2;
}

/* 关闭按钮 */
.g-alert__close {
  @apply absolute right-4 top-4 p-1 rounded hover:bg-black hover:bg-opacity-5 transition-colors;
}

.g-alert__close svg {
  @apply text-sm opacity-60 hover:opacity-100;
}

/* 动画 */
.g-alert-enter-active,
.g-alert-leave-active {
  @apply transition-all duration-300;
}

.g-alert-enter-from {
  @apply opacity-0 -translate-y-2;
}

.g-alert-leave-to {
  @apply opacity-0 translate-y-2;
}

/* 暗色模式支持 */
@media (prefers-color-scheme: dark) {
  .g-alert--success {
    @apply bg-green-900 bg-opacity-30 border-green-700 text-green-300;
  }
  
  .g-alert--info {
    @apply bg-blue-900 bg-opacity-30 border-blue-700 text-blue-300;
  }
  
  .g-alert--warning {
    @apply bg-yellow-900 bg-opacity-30 border-yellow-700 text-yellow-300;
  }
  
  .g-alert--error {
    @apply bg-red-900 bg-opacity-30 border-red-700 text-red-300;
  }
  
  .g-alert__close {
    @apply hover:bg-white hover:bg-opacity-10;
  }
}
</style>