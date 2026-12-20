<template>
  <Teleport to="body">
    <div class="g-message-container">
      <TransitionGroup name="g-message" tag="div">
        <div
          v-for="message in messages"
          :key="message.id"
          :class="getMessageClasses(message)"
          role="alert"
          :aria-live="message.type === 'error' ? 'assertive' : 'polite'"
        >
          <!-- 图标 -->
          <div v-if="message.showIcon" class="g-message__icon">
            <component :is="getMessageIcon(message.type)" size="16" />
          </div>
          
          <!-- 内容 -->
          <div class="g-message__content">
            {{ message.content }}
          </div>
          
          <!-- 关闭按钮 -->
          <button
            v-if="message.closable"
            class="g-message__close"
            @click="close(message.id)"
            :aria-label="t('ui.message.close')"
          >
            <DdClose size="14" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed } from 'vue'
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import { feedbackIconMap } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface MessageItem {
  id: string
  type: 'success' | 'info' | 'warning' | 'error'
  content: string
  duration?: number
  closable?: boolean
  showIcon?: boolean
  onClose?: () => void
}

interface MessageProps {
  maxCount?: number
  placement?: 'top' | 'center'
  offset?: number
}

const { t } = useI18n()

const props = withDefaults(defineProps<MessageProps>(), {
  maxCount: 5,
  placement: 'top',
  offset: 20
})

const messages = ref<MessageItem[]>([])

// 生成唯一ID
const generateId = () => {
  return `message_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// 添加消息
const add = (message: Omit<MessageItem, 'id'>) => {
  const messageItem: MessageItem = {
    id: generateId(),
    showIcon: true,
    closable: true,
    duration: 3000,
    ...message
  }
  
  // 如果超过最大数量，移除最旧的消息
  if (messages.value.length >= props.maxCount) {
    messages.value.shift()
  }
  
  messages.value.push(messageItem)
  
  // 自动关闭
  if (messageItem.duration && messageItem.duration > 0) {
    setTimeout(() => {
      close(messageItem.id)
    }, messageItem.duration)
  }
  
  return messageItem.id
}

// 关闭消息
const close = (id: string) => {
  const index = messages.value.findIndex(msg => msg.id === id)
  if (index > -1) {
    const message = messages.value[index]
    messages.value.splice(index, 1)
    
    if (message.onClose) {
      message.onClose()
    }
  }
}

// 清空所有消息
const clear = () => {
  messages.value = []
}

// 获取消息样式类
const getMessageClasses = (message: MessageItem) => {
  return [
    'g-message',
    `g-message--${message.type}`,
    {
      'g-message--with-icon': message.showIcon,
      'g-message--closable': message.closable
    }
  ]
}

// 获取类型对应图标组件
const getMessageIcon = (type: MessageItem['type']): Component => {
  return feedbackIconMap[type] ?? feedbackIconMap.info
}

// 快捷方法
const success = (content: string, options?: Partial<MessageItem>) => {
  return add({ ...options, type: 'success', content })
}

const info = (content: string, options?: Partial<MessageItem>) => {
  return add({ ...options, type: 'info', content })
}

const warning = (content: string, options?: Partial<MessageItem>) => {
  return add({ ...options, type: 'warning', content })
}

const error = (content: string, options?: Partial<MessageItem>) => {
  return add({ ...options, type: 'error', content })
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

// 计算容器样式
const containerStyle = computed(() => {
  const styles: Record<string, string> = {
    top: `${props.offset}px`
  }
  
  if (props.placement === 'center') {
    styles.top = '50%'
    styles.transform = 'translateY(-50%)'
  }
  
  return styles
})
</script>

<style scoped>
.g-message-container {
  @apply fixed left-1/2 transform -translate-x-1/2 z-[3000] pointer-events-none;
  top: v-bind('containerStyle.top');
}

.g-message {
  @apply flex items-center px-4 py-3 mb-3 rounded-lg shadow-lg backdrop-blur-sm pointer-events-auto;
  @apply bg-white bg-opacity-95 border;
  min-width: 300px;
  max-width: 500px;
}

/* 类型样式 */
.g-message--success {
  @apply border-green-200 text-green-800;
  @apply bg-green-50 bg-opacity-95;
}

.g-message--info {
  @apply border-blue-200 text-blue-800;
  @apply bg-blue-50 bg-opacity-95;
}

.g-message--warning {
  @apply border-yellow-200 text-yellow-800;
  @apply bg-yellow-50 bg-opacity-95;
}

.g-message--error {
  @apply border-red-200 text-red-800;
  @apply bg-red-50 bg-opacity-95;
}

/* 图标 */
.g-message__icon {
  @apply mr-3 flex-shrink-0;
}

.g-message--success .g-message__icon {
  @apply text-green-500;
}

.g-message--info .g-message__icon {
  @apply text-blue-500;
}

.g-message--warning .g-message__icon {
  @apply text-yellow-500;
}

.g-message--error .g-message__icon {
  @apply text-red-500;
}

/* 内容 */
.g-message__content {
  @apply flex-1 text-sm leading-5;
}

/* 关闭按钮 */
.g-message__close {
  @apply ml-3 p-1 rounded hover:bg-black hover:bg-opacity-10 transition-colors;
}

.g-message__close svg {
  @apply text-xs opacity-60 hover:opacity-100;
}

/* 动画 */
.g-message-enter-active {
  @apply transition-all duration-300;
}

.g-message-leave-active {
  @apply transition-all duration-200;
}

.g-message-enter-from {
  @apply opacity-0 -translate-y-4 scale-95;
}

.g-message-leave-to {
  @apply opacity-0 translate-y-2 scale-95;
}

.g-message-move {
  @apply transition-transform duration-300;
}

/* 暗色模式支持 */
@media (prefers-color-scheme: dark) {
  .g-message {
    @apply bg-gray-800 bg-opacity-95 border-gray-600;
  }
  
  .g-message--success {
    @apply bg-green-900 bg-opacity-95 border-green-700 text-green-300;
  }
  
  .g-message--info {
    @apply bg-blue-900 bg-opacity-95 border-blue-700 text-blue-300;
  }
  
  .g-message--warning {
    @apply bg-yellow-900 bg-opacity-95 border-yellow-700 text-yellow-300;
  }
  
  .g-message--error {
    @apply bg-red-900 bg-opacity-95 border-red-700 text-red-300;
  }
  
  .g-message__close {
    @apply hover:bg-white hover:bg-opacity-10;
  }
}
</style>