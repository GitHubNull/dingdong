<template>
  <div class="websocket-message-detail">
    <div v-if="!selectedMessage" class="no-selection">
      <RiMessageLine size="28" class="text-gray-300 mb-3" />
      <p class="text-gray-500">选择一条WebSocket消息查看详情</p>
    </div>
    
    <div v-else class="message-detail-content">
      <div class="detail-header">
        <h4 class="detail-title">
          <RiArrowDownLine v-if="selectedMessage.direction === 'incoming'" size="18" class="text-green-600 mr-2" />
          <RiArrowUpLine v-else size="18" class="text-blue-600 mr-2" />
          {{ selectedMessage.direction === 'incoming' ? '接收消息' : '发送消息' }}
        </h4>
        <div class="detail-meta">
          <span class="meta-item">类型: {{ selectedMessage.type.toUpperCase() }}</span>
          <span class="meta-item">大小: {{ selectedMessage.size }} bytes</span>
          <span class="meta-item">时间: {{ formatTime(selectedMessage.timestamp) }}</span>
        </div>
      </div>
      
      <div class="detail-body">
        <div class="message-content">
          <h5 class="content-title">消息内容</h5>
          <div class="content-display">
            <pre v-if="selectedMessage.type === 'text'" class="text-content">{{ formatTextContent(selectedMessage.data) }}</pre>
            <div v-else class="binary-content">
              <p class="binary-info">二进制数据 ({{ selectedMessage.size }} bytes)</p>
              <div class="binary-actions">
                <button class="action-btn" @click="downloadBinary">
                  <RiDownloadLine size="14" class="mr-1" />
                  下载
                </button>
                <button class="action-btn" @click="viewHex">
                  <RiHexagonLine size="14" class="mr-1" />
                  十六进制查看
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiMessageLine, RiArrowDownLine, RiArrowUpLine, RiDownloadLine, RiHexagonLine } from '@remixicon/vue'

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
  selectedMessage?: WebSocketMessage | null
}

defineProps<Props>()

const formatTime = (timestamp: Date): string => {
  return new Date(timestamp).toLocaleTimeString()
}

const formatTextContent = (data: string | ArrayBuffer): string => {
  if (typeof data === 'string') {
    try {
      // 尝试格式化JSON
      const parsed = JSON.parse(data)
      return JSON.stringify(parsed, null, 2)
    } catch {
      return data
    }
  }
  return '[Binary data]'
}

const downloadBinary = () => {
  console.log('下载二进制数据')
  // 实现下载逻辑
}

const viewHex = () => {
  console.log('查看十六进制')
  // 实现十六进制查看
}
</script>

<style scoped>
.websocket-message-detail {
  @apply h-full flex flex-col bg-white;
}

.no-selection {
  @apply h-full flex flex-col items-center justify-center text-center;
}

.message-detail-content {
  @apply h-full flex flex-col;
}

.detail-header {
  @apply p-4 bg-gray-50 border-b border-gray-200 flex-shrink-0;
}

.detail-title {
  @apply text-lg font-semibold text-gray-800 flex items-center mb-2;
}

.detail-meta {
  @apply flex items-center gap-4 text-sm text-gray-600;
}

.meta-item {
  @apply whitespace-nowrap;
}

.detail-body {
  @apply flex-1 overflow-auto p-4;
}

.message-content {
  @apply h-full;
}

.content-title {
  @apply text-sm font-semibold text-gray-700 mb-3;
}

.content-display {
  @apply h-full;
}

.text-content {
  @apply bg-gray-50 border border-gray-200 rounded p-3 text-sm font-mono overflow-auto h-full;
}

.binary-content {
  @apply bg-gray-50 border border-gray-200 rounded p-4 text-center;
}

.binary-info {
  @apply text-gray-600 mb-4;
}

.binary-actions {
  @apply flex items-center justify-center gap-2;
}

.action-btn {
  @apply px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors;
}
</style>