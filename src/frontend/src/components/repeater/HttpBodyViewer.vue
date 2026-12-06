<!--
  HTTP Body 查看器组件
  根据显示模式显示请求或响应体
-->
<template>
  <div class="http-body-viewer">
    <div class="body-content" :style="fontStyle">
      <div v-if="!body" class="empty-body">
        <GEmpty size="small" :description="t('repeater.viewer.noContent')" />
      </div>
      <div v-else class="body-display">
        <!-- Pretty 模式 -->
        <pre v-if="displayMode === 'pretty'" class="pretty-content">{{ formattedBody }}</pre>
        
        <!-- Raw 模式 -->
        <pre v-else-if="displayMode === 'raw'" class="raw-content">{{ body }}</pre>
        
        <!-- Hex 模式 -->
        <pre v-else-if="displayMode === 'hex'" class="hex-content">{{ hexBody }}</pre>
        
        <!-- Render 模式 -->
        <div v-else-if="displayMode === 'render'" class="render-content">
          <iframe v-if="isHtml" :srcdoc="body" class="render-iframe"></iframe>
          <img v-else-if="isImage" :src="imageDataUrl" class="render-image" />
          <pre v-else class="fallback-content">{{ body }}</pre>
        </div>
      </div>
    </div>
    
    <!-- 工具栏 -->
    <div class="body-toolbar">
      <div class="toolbar-left">
        <span class="content-info">
          {{ contentType }} · {{ bodySize }}
        </span>
      </div>
      <div class="toolbar-right">
        <button
          class="toolbar-btn"
          @click="copyBody"
          :disabled="!body"
        >
          <RiFileCopyLine size="14" />
          {{ t('repeater.viewer.copy') }}
        </button>
        <button
          class="toolbar-btn"
          @click="downloadBody"
          :disabled="!body"
        >
          <RiDownloadLine size="14" />
          {{ t('repeater.viewer.download') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

const { t } = useI18n()
import { RiFileCopyLine, RiDownloadLine } from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'

// Props
interface Props {
  body: string
  contentType: string
  displayMode: 'raw' | 'pretty' | 'hex' | 'render'
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
}

const props = defineProps<Props>()

// Emits
interface Emits {
  (e: 'copy', content: string): void
  (e: 'download', content: string, filename: string): void
}

const emit = defineEmits<Emits>()

// 计算属性
const fontStyle = computed(() => ({
  fontFamily: props.fontSettings.family,
  fontSize: props.fontSettings.size + 'px',
  lineHeight: props.fontSettings.lineHeight
}))

const bodySize = computed(() => {
  if (!props.body) return '0 B'
  const size = new Blob([props.body]).size
  return formatSize(size)
})

const isJson = computed(() => {
  return props.contentType.toLowerCase().includes('json')
})

const isHtml = computed(() => {
  return props.contentType.toLowerCase().includes('html')
})

const isImage = computed(() => {
  return props.contentType.toLowerCase().startsWith('image/')
})

const formattedBody = computed(() => {
  if (!props.body) return ''
  
  if (isJson.value) {
    try {
      return JSON.stringify(JSON.parse(props.body), null, 2)
    } catch {
      return props.body
    }
  }
  
  return props.body
})

const hexBody = computed(() => {
  if (!props.body) return ''
  
  const bytes = new TextEncoder().encode(props.body)
  let hex = ''
  let ascii = ''
  let result = ''
  
  for (let i = 0; i < bytes.length; i++) {
    if (i % 16 === 0 && i > 0) {
      result += `${hex} | ${ascii}\n`
      hex = ''
      ascii = ''
    }
    
    hex += bytes[i].toString(16).padStart(2, '0').toUpperCase() + ' '
    ascii += bytes[i] >= 32 && bytes[i] <= 126 ? String.fromCharCode(bytes[i]) : '.'
  }
  
  // 补齐最后一行
  if (hex) {
    hex = hex.padEnd(48, ' ')
    result += `${hex} | ${ascii}`
  }
  
  return result
})

const imageDataUrl = computed(() => {
  if (!isImage.value || !props.body) return ''
  try {
    return `data:${props.contentType};base64,${btoa(props.body)}`
  } catch {
    return ''
  }
})

// 方法
const formatSize = (bytes: number): string => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

const copyBody = () => {
  emit('copy', props.body)
}

const downloadBody = () => {
  const extension = getFileExtension(props.contentType)
  const filename = `body.${extension}`
  emit('download', props.body, filename)
}

const getFileExtension = (contentType: string): string => {
  const mimeMap: Record<string, string> = {
    'application/json': 'json',
    'text/html': 'html',
    'text/plain': 'txt',
    'application/xml': 'xml',
    'text/xml': 'xml',
    'text/css': 'css',
    'application/javascript': 'js',
    'text/javascript': 'js'
  }
  
  return mimeMap[contentType.toLowerCase()] || 'txt'
}
</script>

<style scoped>
.http-body-viewer {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.body-content {
  flex: 1;
  overflow: auto;
  padding: 1rem;
}

.empty-body {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: #6b7280;
  padding: 2rem;
}

.body-display {
  height: 100%;
}

.pretty-content,
.raw-content,
.hex-content,
.fallback-content {
  margin: 0;
  padding: 1rem;
  background: #1f2937;
  color: #f9fafb;
  border-radius: 0.375rem;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.hex-content {
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.875em;
  line-height: 1.4;
}

.render-content {
  height: 100%;
}

.render-iframe {
  width: 100%;
  height: 100%;
  border: 1px solid #e5e7eb;
  border-radius: 0.375rem;
}

.render-image {
  max-width: 100%;
  height: auto;
  border: 1px solid #e5e7eb;
  border-radius: 0.375rem;
}

.body-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.content-info {
  font-size: 0.875rem;
  color: #6b7280;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #374151;
  border-radius: 0.375rem;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.15s ease;
}

.toolbar-btn:hover:not(:disabled) {
  background: #f9fafb;
  border-color: #9ca3af;
}

.toolbar-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>