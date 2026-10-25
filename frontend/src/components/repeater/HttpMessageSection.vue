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

<style scoped src="./HttpMessageSection.styles.css"></style>