<template>
  <Teleport to="body">
    <Transition name="g-confirm" appear>
      <div
        v-if="visible"
        class="g-confirm"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="contentId"
      >
        <!-- 遮罩层 -->
        <div class="g-confirm__overlay" @click="handleOverlayClick"></div>
        
        <!-- 对话框 -->
        <div class="g-confirm__dialog">
          <!-- 图标 -->
          <div v-if="showIcon" class="g-confirm__icon">
            <component :is="confirmIcon" size="28" />
          </div>
          
          <!-- 内容 -->
          <div class="g-confirm__content">
            <!-- 标题 -->
            <h3 v-if="displayTitle" :id="titleId" class="g-confirm__title">
              {{ displayTitle }}
            </h3>
            
            <!-- 描述 -->
            <div :id="contentId" class="g-confirm__description">
              <slot>{{ displayContent }}</slot>
            </div>
          </div>
          
          <!-- 操作按钮 -->
          <div class="g-confirm__actions">
            <button
              v-if="showCancelButton"
              class="g-confirm__button g-confirm__button--cancel"
              @click="handleCancel"
              :disabled="loading"
            >
              {{ displayCancelText }}
            </button>
            
            <button
              class="g-confirm__button g-confirm__button--confirm"
              :class="confirmButtonClass"
              @click="handleConfirm"
              :disabled="loading"
            >
              <GSpinner v-if="loading" type="circle" size="16" color="currentColor" />
              <span :class="{ 'ml-2': loading }">{{ displayConfirmText }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch, nextTick, onUnmounted } from 'vue'
import GSpinner from './GSpinner.vue'
import { feedbackIconMap } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface ConfirmProps {
  modelValue?: boolean
  title?: string
  content?: string
  type?: 'info' | 'success' | 'warning' | 'error'
  showIcon?: boolean
  showCancelButton?: boolean
  confirmText?: string
  cancelText?: string
  confirmButtonType?: 'primary' | 'danger'
  closable?: boolean
  closeOnClickOverlay?: boolean
  beforeConfirm?: () => Promise<boolean> | boolean
  beforeCancel?: () => Promise<boolean> | boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<ConfirmProps>(), {
  modelValue: false,
  title: undefined,
  content: undefined,
  type: 'warning',
  showIcon: true,
  showCancelButton: true,
  confirmText: undefined,
  cancelText: undefined,
  confirmButtonType: 'primary',
  closable: true,
  closeOnClickOverlay: true
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: []
  cancel: []
  close: []
}>()

const visible = ref(props.modelValue)
const loading = ref(false)

const displayTitle = computed(() => props.title || t('ui.confirm.title'))
const displayContent = computed(() => props.content || t('ui.confirm.content'))
const displayConfirmText = computed(() => props.confirmText || t('ui.confirm.confirm'))
const displayCancelText = computed(() => props.cancelText || t('ui.confirm.cancel'))

// 生成唯一ID
const titleId = `g-confirm-title-${Date.now()}`
const contentId = `g-confirm-content-${Date.now()}`

watch(() => props.modelValue, (newVal) => {
  visible.value = newVal
})

watch(visible, (newVal) => {
  if (newVal) {
    // 聚焦到确认按钮
    nextTick(() => {
      const confirmButton = document.querySelector('.g-confirm__button--confirm') as HTMLButtonElement
      if (confirmButton) {
        confirmButton.focus()
      }
    })
  }
})

const confirmIcon = computed<Component>(() => {
  return feedbackIconMap[props.type] ?? feedbackIconMap.warning
})

const confirmButtonClass = computed(() => {
  return props.confirmButtonType === 'danger' 
    ? 'g-confirm__button--danger' 
    : 'g-confirm__button--primary'
})

const close = () => {
  visible.value = false
  emit('update:modelValue', false)
  emit('close')
}

const handleOverlayClick = () => {
  if (props.closeOnClickOverlay && props.closable) {
    handleCancel()
  }
}

const handleConfirm = async () => {
  if (loading.value) return
  
  try {
    if (props.beforeConfirm) {
      loading.value = true
      const result = await props.beforeConfirm()
      if (!result) {
        loading.value = false
        return
      }
    }
    
    loading.value = false
    emit('confirm')
    close()
  } catch (error) {
    loading.value = false
    console.error('Confirm error:', error)
  }
}

const handleCancel = async () => {
  if (loading.value) return
  
  try {
    if (props.beforeCancel) {
      const result = await props.beforeCancel()
      if (!result) return
    }
    
    emit('cancel')
    close()
  } catch (error) {
    console.error('Cancel error:', error)
  }
}

// 键盘事件处理
const handleKeydown = (event: KeyboardEvent) => {
  if (!visible.value) return
  
  if (event.key === 'Escape' && props.closable) {
    handleCancel()
  } else if (event.key === 'Enter') {
    handleConfirm()
  }
}

// 添加键盘事件监听
if (typeof window !== 'undefined') {
  document.addEventListener('keydown', handleKeydown)
}

// 清理事件监听器
onUnmounted(() => {
  if (typeof window !== 'undefined') {
    document.removeEventListener('keydown', handleKeydown)
  }
})

// 暴露方法
defineExpose({
  close,
  confirm: handleConfirm,
  cancel: handleCancel
})
</script>

<style scoped>
.g-confirm {
  @apply fixed inset-0 z-[2000] flex items-center justify-center p-4;
}

.g-confirm__overlay {
  @apply absolute inset-0 bg-black bg-opacity-50 backdrop-blur-sm;
}

.g-confirm__dialog {
  @apply relative bg-white rounded-lg shadow-2xl max-w-md w-full p-6;
  max-height: 90vh;
  overflow-y: auto;
}

.g-confirm__icon {
  @apply text-center mb-4;
}

.g-confirm__icon i {
  @apply text-4xl;
}

.g-confirm__content {
  @apply text-center mb-6;
}

.g-confirm__title {
  @apply text-lg font-semibold text-gray-900 mb-2;
}

.g-confirm__description {
  @apply text-sm text-gray-600 leading-relaxed;
}

.g-confirm__actions {
  @apply flex gap-3 justify-center;
}

.g-confirm__button {
  @apply px-4 py-2 rounded-md text-sm font-medium transition-colors border;
  @apply focus:outline-none focus:ring-2 focus:ring-offset-2;
  @apply disabled:opacity-50 disabled:cursor-not-allowed;
  @apply flex items-center justify-center;
  min-width: 80px;
}

.g-confirm__button--cancel {
  @apply bg-white text-gray-700 border-gray-300;
  @apply hover:bg-gray-50 focus:ring-gray-500;
}

.g-confirm__button--primary {
  @apply bg-blue-600 text-gray-50 border-blue-600;
  @apply hover:bg-blue-700 focus:ring-blue-500;
}

.g-confirm__button--danger {
  @apply bg-red-600 text-gray-50 border-red-600;
  @apply hover:bg-red-700 focus:ring-red-500;
}

/* 动画 */
.g-confirm-enter-active {
  @apply transition-all duration-300;
}

.g-confirm-leave-active {
  @apply transition-all duration-200;
}

.g-confirm-enter-from {
  @apply opacity-0;
}

.g-confirm-enter-from .g-confirm__dialog {
  @apply scale-95 -translate-y-4;
}

.g-confirm-leave-to {
  @apply opacity-0;
}

.g-confirm-leave-to .g-confirm__dialog {
  @apply scale-95 translate-y-4;
}

/* 暗色模式支持 */
@media (prefers-color-scheme: dark) {
  .g-confirm__dialog {
    @apply bg-gray-800 text-on-accent;
  }
  
  .g-confirm__title {
    @apply text-gray-100;
  }
  
  .g-confirm__description {
    @apply text-gray-300;
  }
  
  .g-confirm__button--cancel {
    @apply bg-gray-700 text-gray-300 border-gray-600;
    @apply hover:bg-gray-600;
  }
}
</style>