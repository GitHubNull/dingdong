<template>
  <Teleport to="body">
    <div class="toast-container">
      <Transition
        v-for="toast in toasts"
        :key="toast.id"
        name="toast"
        appear
      >
        <div
          :class="[
            'toast',
            `toast--${toast.type}`,
            { 'toast--dismissible': toast.dismissible }
          ]"
        >
          <div class="toast__icon">
            <component :is="getToastIcon(toast.type)" size="18" />
          </div>

          <div class="toast__content">
            <div v-if="toast.title" class="toast__title">{{ toast.title }}</div>
            <div class="toast__message">{{ toast.message }}</div>
          </div>

          <button
            v-if="toast.dismissible"
            @click="dismiss(toast.id)"
            class="toast__close"
            :aria-label="t('ui.toast.close')"
            :title="t('ui.toast.close')"
          >
            <DdClose size="16" />
          </button>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import { useToast } from '../../../composables/useToast'
import { feedbackIconMap } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface ToastOptions {
  id?: string
  type?: 'success' | 'error' | 'warning' | 'info'
  title?: string
  message: string
  duration?: number
  dismissible?: boolean
}

// 直接消费 useToast 的模块级共享 toasts，
// 与 toast.success/error/warning/info 单例共用同一份状态
const { t } = useI18n()

const { toasts, show, dismiss, clear, success, error, warning, info } = useToast()

const getToastIcon = (type: ToastOptions['type']): Component => {
  return feedbackIconMap[type ?? 'info'] ?? feedbackIconMap.info
}

// 保持组件实例 API 与调用方兼容（内部转发到共享单例）
defineExpose({
  show,
  dismiss,
  clear,
  success,
  error,
  warning,
  info
})
</script>

<style scoped>
.toast-container {
  @apply fixed top-4 right-4 z-[3000] flex flex-col gap-2 pointer-events-none;
  max-width: 420px;
}

.toast {
  @apply flex items-start gap-3 p-4 bg-white rounded-lg shadow-lg border pointer-events-auto;
  @apply transition-all duration-300 ease-out;
  min-width: 300px;
}

.toast--success {
  @apply border-green-200 bg-green-50;
}

.toast--error {
  @apply border-red-200 bg-red-50;
}

.toast--warning {
  @apply border-yellow-200 bg-yellow-50;
}

.toast--info {
  @apply border-blue-200 bg-blue-50;
}

.toast__icon {
  @apply flex-shrink-0 w-5 h-5 flex items-center justify-center;
}

.toast--success .toast__icon {
  @apply text-green-600;
}

.toast--error .toast__icon {
  @apply text-red-600;
}

.toast--warning .toast__icon {
  @apply text-yellow-600;
}

.toast--info .toast__icon {
  @apply text-blue-600;
}

.toast__content {
  @apply flex-1 min-w-0;
}

.toast__title {
  @apply font-medium text-gray-900 text-sm;
}

.toast__message {
  @apply text-gray-700 text-sm;
}

.toast--success .toast__title,
.toast--success .toast__message {
  @apply text-green-800;
}

.toast--error .toast__title,
.toast--error .toast__message {
  @apply text-red-800;
}

.toast--warning .toast__title,
.toast--warning .toast__message {
  @apply text-yellow-800;
}

.toast--info .toast__title,
.toast--info .toast__message {
  @apply text-blue-800;
}

.toast__close {
  @apply flex-shrink-0 w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-700;
  @apply transition-colors cursor-pointer bg-transparent border-0;
}

/* 动画效果 */
.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease-out;
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%) scale(0.9);
}

.toast-leave-to {
  opacity: 0;
  transform: translateX(100%) scale(0.9);
}

.toast-enter-to,
.toast-leave-from {
  opacity: 1;
  transform: translateX(0) scale(1);
}
</style>
