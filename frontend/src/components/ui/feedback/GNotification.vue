<template>
  <Teleport to="body">
    <div :class="containerClasses">
      <TransitionGroup name="g-notification" tag="div">
        <div
          v-for="notification in notifications"
          :key="notification.id"
          :class="getNotificationClasses(notification)"
          role="alert"
          :aria-live="notification.type === 'error' ? 'assertive' : 'polite'"
        >
          <!-- 图标 -->
          <div v-if="notification.showIcon" class="g-notification__icon">
            <component :is="getNotificationIcon(notification.type)" size="18" />
          </div>
          
          <!-- 内容区域 -->
          <div class="g-notification__content">
            <!-- 标题 -->
            <div v-if="notification.title" class="g-notification__title">
              {{ notification.title }}
            </div>
            
            <!-- 描述 -->
            <div class="g-notification__description">
              {{ notification.description }}
            </div>
            
            <!-- 操作按钮 -->
            <div v-if="notification.actions && notification.actions.length" class="g-notification__actions">
              <button
                v-for="(action, index) in notification.actions"
                :key="index"
                :class="getActionClasses(action.type)"
                @click="handleAction(notification.id, action)"
              >
                {{ action.label }}
              </button>
            </div>
          </div>
          
          <!-- 关闭按钮 -->
          <button
            v-if="notification.closable"
            class="g-notification__close"
            @click="close(notification.id)"
            aria-label="关闭通知"
          >
            <RiCloseLine size="14" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { RiCloseLine } from '@remixicon/vue'
import { feedbackIconMap } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface NotificationAction {
  label: string
  type?: 'primary' | 'secondary' | 'link'
  onClick?: () => void
}

export interface NotificationItem {
  id: string
  type: 'success' | 'info' | 'warning' | 'error'
  title?: string
  description: string
  duration?: number
  closable?: boolean
  showIcon?: boolean
  actions?: NotificationAction[]
  onClose?: () => void
}

interface NotificationProps {
  maxCount?: number
  placement?: 'topRight' | 'topLeft' | 'bottomRight' | 'bottomLeft'
  offset?: number
}

const props = withDefaults(defineProps<NotificationProps>(), {
  maxCount: 5,
  placement: 'topRight',
  offset: 20
})

const notifications = ref<NotificationItem[]>([])

// 生成唯一ID
const generateId = () => {
  return `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// 添加通知
const add = (notification: Omit<NotificationItem, 'id'>) => {
  const notificationItem: NotificationItem = {
    id: generateId(),
    showIcon: true,
    closable: true,
    duration: 4500,
    ...notification
  }
  
  // 如果超过最大数量，移除最旧的通知
  if (notifications.value.length >= props.maxCount) {
    notifications.value.shift()
  }
  
  notifications.value.push(notificationItem)
  
  // 自动关闭
  if (notificationItem.duration && notificationItem.duration > 0) {
    setTimeout(() => {
      close(notificationItem.id)
    }, notificationItem.duration)
  }
  
  return notificationItem.id
}

// 关闭通知
const close = (id: string) => {
  const index = notifications.value.findIndex(n => n.id === id)
  if (index > -1) {
    const notification = notifications.value[index]
    notifications.value.splice(index, 1)
    
    if (notification.onClose) {
      notification.onClose()
    }
  }
}

// 清空所有通知
const clear = () => {
  notifications.value = []
}

// 处理操作按钮点击
const handleAction = (id: string, action: NotificationAction) => {
  if (action.onClick) {
    action.onClick()
  }
  // 执行操作后关闭通知
  close(id)
}

// 获取容器样式类
const containerClasses = computed(() => {
  const baseClasses = ['g-notification-container']
  
  switch (props.placement) {
    case 'topRight':
      baseClasses.push('g-notification-container--top-right')
      break
    case 'topLeft':
      baseClasses.push('g-notification-container--top-left')
      break
    case 'bottomRight':
      baseClasses.push('g-notification-container--bottom-right')
      break
    case 'bottomLeft':
      baseClasses.push('g-notification-container--bottom-left')
      break
  }
  
  return baseClasses
})

// 获取通知样式类
const getNotificationClasses = (notification: NotificationItem) => {
  return [
    'g-notification',
    `g-notification--${notification.type}`,
    {
      'g-notification--with-icon': notification.showIcon,
      'g-notification--closable': notification.closable
    }
  ]
}

// 获取类型对应图标组件
const getNotificationIcon = (type: NotificationItem['type']): Component => {
  return feedbackIconMap[type] ?? feedbackIconMap.info
}

// 获取操作按钮样式类
const getActionClasses = (type?: NotificationAction['type']) => {
  const baseClasses = ['g-notification__action']
  
  switch (type) {
    case 'primary':
      baseClasses.push('g-notification__action--primary')
      break
    case 'link':
      baseClasses.push('g-notification__action--link')
      break
    default:
      baseClasses.push('g-notification__action--secondary')
  }
  
  return baseClasses
}

// 快捷方法
const success = (description: string, options?: Partial<NotificationItem>) => {
  return add({ ...options, type: 'success', description })
}

const info = (description: string, options?: Partial<NotificationItem>) => {
  return add({ ...options, type: 'info', description })
}

const warning = (description: string, options?: Partial<NotificationItem>) => {
  return add({ ...options, type: 'warning', description })
}

const error = (description: string, options?: Partial<NotificationItem>) => {
  return add({ ...options, type: 'error', description })
}

// 暴露方法
defineExpose({
  add,
  close,
  clear,
  success,
  info,
  warning,
  error
})
</script>

<style scoped>
.g-notification-container {
  @apply fixed z-50 pointer-events-none;
}

.g-notification-container--top-right {
  top: v-bind('props.offset + "px"');
  right: v-bind('props.offset + "px"');
}

.g-notification-container--top-left {
  top: v-bind('props.offset + "px"');
  left: v-bind('props.offset + "px"');
}

.g-notification-container--bottom-right {
  bottom: v-bind('props.offset + "px"');
  right: v-bind('props.offset + "px"');
}

.g-notification-container--bottom-left {
  bottom: v-bind('props.offset + "px"');
  left: v-bind('props.offset + "px"');
}

.g-notification {
  @apply flex p-4 mb-3 rounded-lg shadow-lg backdrop-blur-sm pointer-events-auto;
  @apply bg-white border;
  width: 350px;
  max-width: 90vw;
}

/* 类型样式 */
.g-notification--success {
  @apply border-green-200 text-green-800 bg-green-50;
}

.g-notification--info {
  @apply border-blue-200 text-blue-800 bg-blue-50;
}

.g-notification--warning {
  @apply border-yellow-200 text-yellow-800 bg-yellow-50;
}

.g-notification--error {
  @apply border-red-200 text-red-800 bg-red-50;
}

/* 图标 */
.g-notification__icon {
  @apply mr-3 mt-0.5 flex-shrink-0;
}

.g-notification--success .g-notification__icon {
  @apply text-green-500;
}

.g-notification--info .g-notification__icon {
  @apply text-blue-500;
}

.g-notification--warning .g-notification__icon {
  @apply text-yellow-500;
}

.g-notification--error .g-notification__icon {
  @apply text-red-500;
}

/* 内容 */
.g-notification__content {
  @apply flex-1 min-w-0;
}

.g-notification__title {
  @apply font-medium text-sm mb-1;
}

.g-notification__description {
  @apply text-sm leading-5 text-gray-600;
}

.g-notification__actions {
  @apply mt-3 flex gap-2;
}

.g-notification__action {
  @apply px-3 py-1 text-xs rounded border transition-colors;
}

.g-notification__action--primary {
  @apply bg-blue-500 text-white border-blue-500 hover:bg-blue-600;
}

.g-notification__action--secondary {
  @apply bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200;
}

.g-notification__action--link {
  @apply bg-transparent text-blue-600 border-transparent hover:text-blue-700 hover:underline;
}

/* 关闭按钮 */
.g-notification__close {
  @apply ml-3 p-1 rounded hover:bg-black hover:bg-opacity-10 transition-colors flex-shrink-0;
  margin-top: -4px;
  margin-right: -8px;
}

.g-notification__close svg {
  @apply text-sm opacity-60 hover:opacity-100;
}

/* 动画 */
.g-notification-enter-active {
  @apply transition-all duration-300;
}

.g-notification-leave-active {
  @apply transition-all duration-200;
}

.g-notification-enter-from {
  @apply opacity-0 scale-95;
  transform: translateX(100%);
}

.g-notification-leave-to {
  @apply opacity-0 scale-95;
  transform: translateX(100%);
}

.g-notification-move {
  @apply transition-transform duration-300;
}

/* 左侧位置的动画 */
.g-notification-container--top-left .g-notification-enter-from,
.g-notification-container--bottom-left .g-notification-enter-from,
.g-notification-container--top-left .g-notification-leave-to,
.g-notification-container--bottom-left .g-notification-leave-to {
  transform: translateX(-100%) scale(0.95);
}

/* 暗色模式支持 */
@media (prefers-color-scheme: dark) {
  .g-notification {
    @apply bg-gray-800 border-gray-600;
  }
  
  .g-notification--success {
    @apply bg-green-900 bg-opacity-30 border-green-700 text-green-300;
  }
  
  .g-notification--info {
    @apply bg-blue-900 bg-opacity-30 border-blue-700 text-blue-300;
  }
  
  .g-notification--warning {
    @apply bg-yellow-900 bg-opacity-30 border-yellow-700 text-yellow-300;
  }
  
  .g-notification--error {
    @apply bg-red-900 bg-opacity-30 border-red-700 text-red-300;
  }
  
  .g-notification__description {
    @apply text-gray-300;
  }
  
  .g-notification__action--secondary {
    @apply bg-gray-700 text-gray-300 border-gray-600 hover:bg-gray-600;
  }
  
  .g-notification__close {
    @apply hover:bg-white hover:bg-opacity-10;
  }
}
</style>