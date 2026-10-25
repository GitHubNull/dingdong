<template>
  <div class="websocket-message-list">
    <div class="message-list-header">
      <div class="list-controls">
        <div class="filter-controls">
          <select v-model="directionFilter" class="filter-select">
            <option value="">全部方向</option>
            <option value="incoming">接收</option>
            <option value="outgoing">发送</option>
          </select>
          <select v-model="typeFilter" class="filter-select">
            <option value="">全部类型</option>
            <option value="text">文本</option>
            <option value="binary">二进制</option>
          </select>
        </div>
      </div>
    </div>
    
    <div class="message-list">
      <div 
        v-for="message in filteredMessages"
        :key="message.id"
        class="message-item"
        :class="{ 
          'selected': selectedMessage?.id === message.id,
          'incoming': message.direction === 'incoming',
          'outgoing': message.direction === 'outgoing'
        }"
        @click="selectMessage(message)"
      >
        <div class="message-direction">
          <RiArrowDownLine v-if="message.direction === 'incoming'" size="16" class="text-green-600" />
          <RiArrowUpLine v-else size="16" class="text-blue-600" />
        </div>
        <div class="message-info">
          <div class="message-type">{{ message.type.toUpperCase() }}</div>
          <div class="message-data">{{ formatMessageData(message.data) }}</div>
          <div class="message-meta">
            <span class="message-time">{{ formatTime(message.timestamp) }}</span>
            <span class="message-size">{{ message.size }} bytes</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { RiArrowDownLine, RiArrowUpLine } from '@remixicon/vue'

// WebSocket消息接口
interface WebSocketMessage {
  id: string
  connectionId: string
  direction: 'incoming' | 'outgoing'
  type: 'text' | 'binary'
  data: string | ArrayBuffer
  timestamp: Date
  size: number
  url?: string
}

interface Props {
  messages: WebSocketMessage[]
  selectedMessage?: WebSocketMessage | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'message-select': [message: WebSocketMessage]
  'send-to-repeater': [messages: WebSocketMessage[]]
}>()

const directionFilter = ref('')
const typeFilter = ref('')

const filteredMessages = computed(() => {
  let result = props.messages || []
  
  if (directionFilter.value) {
    result = result.filter(msg => msg.direction === directionFilter.value)
  }
  
  if (typeFilter.value) {
    result = result.filter(msg => msg.type === typeFilter.value)
  }
  
  return result
})

const selectMessage = (message: WebSocketMessage) => {
  emit('message-select', message)
}

const formatMessageData = (data: string | ArrayBuffer): string => {
  if (typeof data === 'string') {
    return data.length > 100 ? data.substring(0, 100) + '...' : data
  } else {
    return `[Binary data: ${data.byteLength} bytes]`
  }
}

const formatTime = (timestamp: Date): string => {
  return new Date(timestamp).toLocaleTimeString()
}
</script>

<style scoped>
.websocket-message-list {
  @apply h-full flex flex-col bg-white;
}

.message-list-header {
  @apply p-3 bg-gray-50 border-b border-gray-200;
}

.list-controls {
  @apply flex items-center gap-3;
}

.filter-controls {
  @apply flex items-center gap-2;
}

.filter-select {
  @apply px-2 py-1 text-sm border border-gray-200 rounded;
}

.message-list {
  @apply flex-1 overflow-auto p-2 space-y-1;
}

.message-item {
  @apply flex items-center gap-3 p-3 border rounded cursor-pointer hover:bg-gray-50 transition-colors;
}

.message-item.selected {
  @apply border-blue-500 bg-blue-50;
}

.message-item.incoming {
  @apply border-l-4 border-l-green-500;
}

.message-item.outgoing {
  @apply border-l-4 border-l-blue-500;
}

.message-direction {
  @apply flex items-center justify-center w-8 h-8;
}

.message-info {
  @apply flex-1 min-w-0;
}

.message-type {
  @apply text-xs font-mono bg-gray-100 text-gray-700 px-2 py-1 rounded inline-block mb-1;
}

.message-data {
  @apply text-sm text-gray-900 font-medium truncate;
}

.message-meta {
  @apply flex items-center gap-3 text-xs text-gray-500 mt-1;
}

.message-time,
.message-size {
  @apply whitespace-nowrap;
}
</style>