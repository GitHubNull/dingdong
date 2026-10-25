<!--
  HTTP消息部分组件
  显示单个HTTP消息（请求或响应）的详细信息
-->
<template>
  <div class="http-message-section">
    <!-- 消息头部信息 -->
    <div class="message-header">
      <div class="request-line" v-if="type === 'request'">
        <span class="method" :class="getMethodClass(message.method)">{{ message.method }}</span>
        <span class="url" :title="message.host + message.path">{{ message.host }}{{ message.path }}</span>
        <span class="protocol">HTTP/1.1</span>
      </div>
      <div class="response-line" v-else>
        <span class="protocol">HTTP/1.1</span>
        <span class="status" :class="getStatusClass(message.statusCode)">
          {{ message.statusCode }} {{ getStatusText(message.statusCode) }}
        </span>
      </div>
      
      <!-- 操作按钮 -->
      <div class="header-actions">
        <button class="action-btn" @click="copyContent" title="复制" aria-label="复制">
          <RiFileCopyLine size="14" />
        </button>
        <button class="action-btn" @click="downloadContent" title="下载" aria-label="下载">
          <RiDownloadLine size="14" />
        </button>
      </div>
    </div>
    
    <!-- 原始报文显示模式 - 使用HttpRawView组件 -->
    <div v-if="displayMode === 'raw'" class="raw-message-section">
      <HttpRawView
        ref="httpRawViewRef"
        :content="generateContent()"
        :font-settings="props.fontSettings"
      />
    </div>
    
    <!-- 十六进制显示模式 -->
    <div v-else-if="displayMode === 'hex'" class="hex-message-section">
      <HttpHexView 
        :content="generateContent()" 
        :font-settings="props.fontSettings"
      />
    </div>
    
    <!-- 渲染显示模式 - 使用HttpRenderView组件 -->
    <div v-else-if="displayMode === 'render'" class="render-message-section">
      <HttpRenderView
        :content="generateRenderContent()"
        :raw-body="bodyContent"
        :content-type="contentType"
        :headers="renderHeaders"
        :is-request="type === 'request'"
        :font-settings="props.fontSettings"
      />
    </div>
    
    <!-- 美化显示模式 - 使用HttpPrettyView组件 -->
    <div v-else class="pretty-message-section">
      <HttpPrettyView
        ref="httpPrettyViewRef"
        :raw-content="generateContent()"
        :font-settings="props.fontSettings"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiFileCopyLine, RiDownloadLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import { getMethodClass, getStatusClass } from '../../utils/request-utils'
import HttpHexView from '../views/http/HttpHexView.vue'
import HttpPrettyView from '../views/http/HttpPrettyView.vue'
import HttpRawView from '../views/http/HttpRawView.vue'
import HttpRenderView from '../views/http/HttpRenderView.vue'
// 暂时注释掉这些组件，使用简单的内联显示
// import HttpRawContent from './content/HttpRawContent.vue'
// import HttpPrettyContent from './content/HttpPrettyContent.vue'
// import HttpRenderContent from './content/HttpRenderContent.vue'

interface Props {
  message: RequestItem
  type: 'request' | 'response'
  displayMode: 'raw' | 'pretty' | 'hex' | 'render'
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
}

interface Emits {
  (e: 'copy', content: string): void
  (e: 'download', content: string, filename: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

// 组件引用
const httpRawViewRef = ref<InstanceType<typeof HttpRawView>>()
const httpPrettyViewRef = ref<InstanceType<typeof HttpPrettyView>>()

// 计算属性
const headers = computed<Record<string, string | string[]>>(() => {
  if (props.type === 'request') {
    return props.message.headers || {}
  } else {
    return props.message.responseHeaders || {}
  }
})

const headerEntries = computed(() => {
  return Object.entries(headers.value)
})

// 渲染视图使用的字符串化响应头
const renderHeaders = computed<Record<string, string>>(() => {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers.value)) {
    result[key] = Array.isArray(value) ? value.join(', ') : value
  }
  return result
})

const bodyContent = computed(() => {
  if (props.type === 'request') {
    return props.message.requestBody || ''
  } else {
    return props.message.responseBody || ''
  }
})

const hasBody = computed(() => {
  return Boolean(bodyContent.value)
})

const contentType = computed(() => {
  const normalizeContentType = (value: string | string[] | undefined): string => {
    if (!value) return 'text/plain'
    return Array.isArray(value) ? value.join(', ') : value
  }
  if (props.type === 'request') {
    const headersValue = headers.value
    return normalizeContentType(headersValue['content-type'] || headersValue['Content-Type'])
  } else {
    // 对于响应，优先从message的contentType字段获取，这已经是处理过的
    const responseContentType = props.message.contentType ||
                               normalizeContentType(headers.value['content-type'] || headers.value['Content-Type'])
    
    console.log('Response contentType computation:', {
      messageContentType: props.message.contentType,
      headersContentType: headers.value['content-type'] || headers.value['Content-Type'],
      final: responseContentType
    })

    return responseContentType
  }
})

// 暂时简化displayComponent
// const displayComponent = computed(() => {
//   switch (props.displayMode) {
//     case 'pretty': return HttpPrettyContent
//     case 'hex': return HttpHexContent
//     case 'render': return HttpRenderContent
//     default: return HttpRawContent
//   }
// })

// 方法
const formatHeaderValue = (value: string | string[]): string => {
  if (Array.isArray(value)) {
    return value.join(', ')
  }
  return String(value)
}

const getStatusText = (statusCode: number): string => {
  const statusTexts: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    204: 'No Content',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    500: 'Internal Server Error'
  }
  return statusTexts[statusCode] || 'Unknown'
}

const generateContent = (): string => {
  const lines: string[] = []
  
  // 请求行或状态行
  if (props.type === 'request') {
    lines.push(`${props.message.method} ${props.message.path} HTTP/1.1`)
  } else {
    lines.push(`HTTP/1.1 ${props.message.statusCode} ${getStatusText(props.message.statusCode || 0)}`)
  }
  
  // Headers
  headerEntries.value.forEach(([key, value]) => {
    lines.push(`${key}: ${formatHeaderValue(value)}`)
  })
  
  // 空行
  lines.push('')
  
  // Body
  if (hasBody.value) {
    lines.push(String(bodyContent.value))
  }
  
  return lines.join('\r\n')
}

const generateRenderContent = (): string => {
  const lines: string[] = []
  
  // 请求行或状态行
  if (props.type === 'request') {
    lines.push(`${props.message.method} ${props.message.host || ''}${props.message.path} HTTP/1.1`)
  } else {
    lines.push(`HTTP/1.1 ${props.message.statusCode} ${getStatusText(props.message.statusCode || 0)}`)
  }
  
  // Headers
  headerEntries.value.forEach(([key, value]) => {
    lines.push(`${key}: ${formatHeaderValue(value)}`)
  })
  
  // 空行
  lines.push('')
  
  // Body - 对于渲染模式，保持原始数据
  if (hasBody.value) {
    const rawBody = bodyContent.value
    if (typeof rawBody === 'string') {
      lines.push(rawBody)
    } else {
      lines.push(String(rawBody))
    }
  }
  
  return lines.join('\r\n')
}

const copyContent = () => {
  const content = generateContent()
  emit('copy', content)
}

const downloadContent = () => {
  const content = generateContent()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `${props.type}-${timestamp}.txt`
  emit('download', content, filename)
}
</script>

<style scoped>
.http-message-section {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.message-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-family: 'JetBrains Mono', 'Monaco', monospace;
}

.request-line, .response-line {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.875rem;
}

.method {
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  font-weight: 600;
  font-size: 0.75rem;
}

.url {
  color: #374151;
  font-weight: 500;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  margin-right: 0.75rem;
}

.protocol {
  color: #6b7280;
  font-size: 0.75rem;
}

.status {
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  font-weight: 600;
  font-size: 0.875rem;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.action-btn {
  padding: 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 0.25rem;
  background: white;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn:hover {
  background: #f9fafb;
  color: #374151;
}

.headers-section, .body-section {
  flex-shrink: 0;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #374151;
}

.headers-content {
  max-height: 200px;
  overflow-y: auto;
  background: white;
}

.header-item {
  display: flex;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid #f1f5f9;
  font-family: 'JetBrains Mono', 'Monaco', monospace;
  font-size: 0.75rem;
}

.header-item:last-child {
  border-bottom: none;
}

.header-name {
  min-width: 150px;
  color: #3b82f6;
  font-weight: 600;
}

.header-value {
  color: #374151;
  word-break: break-all;
}

.body-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.body-content {
  flex: 1;
  overflow: hidden;
}

.simple-body-display {
  margin: 0;
  padding: 1rem;
  background: #1f2937;
  color: #f9fafb;
  border-radius: 0.375rem;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.875rem;
  line-height: 1.4;
}

.no-body {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  color: #9ca3af;
  font-style: italic;
}

/* 原始报文显示样式 */
.raw-message-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 十六进制显示样式 */
.hex-message-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.raw-content {
  flex: 1;
  overflow: hidden;
}

.raw-display {
  margin: 0;
  padding: 1rem;
  background: #1f2937;
  color: #f9fafb;
  border-radius: 0.375rem;
  overflow: auto;
  white-space: pre;
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.875rem;
  line-height: 1.4;
  height: 100%;
}

/* 美化显示模式 - 使用HttpPrettyView组件 */
.pretty-message-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 搜索工具栏样式 */
.search-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.search-input-group {
  display: flex;
  align-items: center;
  position: relative;
}

.search-input {
  padding: 0.375rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  min-width: 200px;
  background: white;
}

.search-input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.search-btn {
  margin-left: 0.5rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 0.375rem;
  background: white;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.15s ease;
}

.search-btn:hover:not(:disabled) {
  background: #f9fafb;
  color: #374151;
}

.search-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.search-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.search-results {
  font-size: 0.875rem;
  color: #6b7280;
  font-weight: 500;
  min-width: 60px;
  text-align: center;
}

.search-navigation {
  display: flex;
  gap: 0.25rem;
}

.nav-btn {
  padding: 0.25rem 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 0.25rem;
  background: white;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.15s ease;
}

.nav-btn:hover:not(:disabled) {
  background: #f9fafb;
  color: #374151;
}

.nav-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 搜索高亮样式 */
:deep(.search-highlight) {
  background: #fef3c7;
  color: #92400e;
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
}

:deep(.search-highlight.current) {
  background: #fbbf24;
  color: #78350f;
  box-shadow: 0 0 0 2px #f59e0b;
}
</style>