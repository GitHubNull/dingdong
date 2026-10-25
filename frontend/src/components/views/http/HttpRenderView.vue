<template>
  <div class="h-full flex flex-col bg-white">
    <div class="flex justify-between items-center p-3 border-b border-gray-200 bg-gray-50">
      <div class="flex items-center gap-4">
        <div class="flex border border-gray-300 rounded-lg overflow-hidden bg-white">
          <button 
            class="px-3 py-2 text-sm font-medium border-r border-gray-300 transition-colors flex items-center gap-2"
            :class="viewMode === 'iframe' ? 'bg-blue-500 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'"
            @click="viewMode = 'iframe'"
            title="iframe预览"
          >
            <RiEyeLine size="14" />
            预览
          </button>
          <button 
            class="px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2"
            :class="viewMode === 'source' ? 'bg-blue-500 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'"
            @click="viewMode = 'source'"
            title="源代码"
          >
            <RiCodeLine size="14" />
            源码
          </button>
        </div>
        <div v-if="renderInfo" class="flex gap-3">
          <span class="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded">{{ renderInfo.contentType }}</span>
          <span class="px-2 py-1 bg-gray-100 text-gray-700 text-xs font-medium rounded">{{ formatSize(renderInfo.size) }}</span>
        </div>
      </div>
      <div class="flex gap-1">
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="refreshRender"
          title="刷新"
        >
          <RiRefreshLine size="16" />
        </button>
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="openInNewTab"
          title="在新标签页中打开"
        >
          <RiExternalLinkLine size="16" />
        </button>
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="saveAsFile"
          title="保存为文件"
        >
          <RiDownloadLine size="16" />
        </button>
      </div>
    </div>

    <div class="flex-1 overflow-hidden">
      <!-- iframe预览模式 -->
      <div v-if="viewMode === 'iframe'" class="h-full">
        <div v-if="!isRenderableContent" class="h-full flex flex-col items-center justify-center text-center p-8">
          <RiAlertLine size="28" class="text-amber-500 mb-3" />
          <h3 class="text-lg font-semibold text-gray-800 mb-2">{{ props.isRequest ? '请求内容' : '无法渲染此内容' }}</h3>
          <p class="text-sm text-gray-600 mb-4 max-w-md">{{ props.isRequest ? '请求报文已自动切换到源码模式以获得更好的显示效果' : '此内容不包含可渲染的HTML、图片或其他可视化内容' }}</p>
          <GButton variant="primary" @click="viewMode = 'source'">
            查看源码
          </GButton>
        </div>
        
        <!-- 图片渲染 -->
        <div v-else-if="isImageContent" class="h-full flex flex-col">
          <div class="flex items-center gap-2 p-3 border-b border-gray-200 bg-slate-50">
            <GButton variant="secondary" size="sm" @click="zoomIn" title="放大">
              <RiAddLine size="16" />
            </GButton>
            <GButton variant="secondary" size="sm" @click="zoomOut" title="缩小">
              <RiSubtractLine size="16" />
            </GButton>
            <GButton variant="secondary" size="sm" @click="resetZoom" title="重置缩放">
              <RiRefreshLine size="16" />
            </GButton>
            <span class="text-sm text-gray-600 font-medium ml-2">{{ Math.round(zoomLevel * 100) }}%</span>
          </div>
          <div class="flex-1 overflow-auto flex items-center justify-center p-4 image-wrapper" @wheel="handleWheel">
            <img 
              ref="imageElement"
              :src="mediaDataUrl"
              :style="{ transform: `scale(${zoomLevel})` }"
              class="rendered-image"
              @load="onImageLoad"
              @error="onImageError"
            />
          </div>
        </div>
        
        <!-- 视频渲染 -->
        <div v-else-if="isVideoContent" class="h-full flex flex-col items-center justify-center p-4">
          <div class="w-full max-w-4xl">
            <video 
              controls 
              :src="mediaDataUrl"
              class="w-full max-h-[70vh] rounded-lg shadow-md"
              @error="onMediaError"
            >
              <p class="text-center text-gray-600">您的浏览器不支持视频播放</p>
            </video>
          </div>
        </div>
        
        <!-- 音频渲染 -->
        <div v-else-if="isAudioContent" class="h-full flex flex-col items-center justify-center p-4">
          <div class="w-full max-w-2xl">
            <div class="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-6 text-center">
              <RiMusicLine size="28" class="text-indigo-500 mx-auto mb-2" />
              <h3 class="text-lg font-semibold text-gray-800 mb-4">🎵 音频文件</h3>
              <audio 
                controls 
                :src="mediaDataUrl"
                class="w-full"
                @error="onMediaError"
              >
                <p class="text-gray-600">您的浏览器不支持音频播放</p>
              </audio>
            </div>
          </div>
        </div>
        
        <!-- PDF渲染 -->
        <div v-else-if="isPdfContent" class="h-full flex flex-col">
          <div v-if="pdfLoadError" class="h-full flex flex-col items-center justify-center p-4">
            <RiFilePdfLine size="28" class="text-red-500 mb-3" />
            <h3 class="text-lg font-semibold text-gray-800 mb-2">📄 PDF文档</h3>
            <p class="text-gray-600 mb-4">无法在此处预览PDF，请下载查看</p>
            <GButton variant="primary" @click="saveAsFile">
              <RiDownloadLine size="16" />
              下载PDF
            </GButton>
          </div>
          <iframe 
            v-else
            :src="mediaDataUrl"
            class="w-full h-full border-0"
            @error="onPdfError"
          ></iframe>
        </div>
        
        <!-- HTML渲染 -->
        <iframe 
          v-else-if="isHtmlContent"
          ref="previewFrame"
          class="preview-frame"
          :srcdoc="sanitizedContent"
          sandbox="allow-same-origin allow-scripts allow-forms"
          @load="onFrameLoad"
        ></iframe>
      </div>

      <!-- 源代码模式 -->
      <div v-else-if="viewMode === 'source'" class="h-full flex flex-col">
        <div class="flex justify-between items-center p-2 border-b border-gray-200 bg-slate-50">
          <div class="flex gap-4 text-xs text-gray-600">
            <span>行数: {{ lineCount }}</span>
            <span>字符数: {{ charCount }}</span>
          </div>
          <div class="flex gap-1">
            <GButton 
              variant="toolbar"
              size="sm"
              @click="toggleLineNumbers"
              :class="{ 'active': showLineNumbers }"
              title="行号"
            >
              <RiListOrdered size="14" />
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              @click="toggleWordWrap"
              :class="{ 'active': wordWrap }"
              title="自动换行"
            >
              <RiTextWrap size="14" />
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              @click="copySource"
              title="复制源码"
            >
              <RiFileCopyLine size="14" />
            </GButton>
          </div>
        </div>
        <div class="flex-1 flex overflow-hidden">
          <div v-if="showLineNumbers" class="bg-slate-50 border-r border-slate-200 p-3 select-none min-w-[60px] text-right overflow-hidden">
            <div 
              v-for="line in lineCount" 
              :key="line"
              class="leading-6 text-gray-400 font-mono text-xs"
            >
              {{ line }}
            </div>
          </div>
          <pre 
            class="flex-1 m-0 p-3 font-mono text-sm leading-6 whitespace-pre overflow-auto bg-white text-gray-800"
            :class="{ 
              'pl-4': showLineNumbers,
              'whitespace-pre-wrap break-all': wordWrap
            }"
            v-html="highlightedSource"
          ></pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { RiEyeLine, RiCodeLine, RiRefreshLine, RiExternalLinkLine, RiDownloadLine, RiAlertLine, RiAddLine, RiSubtractLine, RiMusicLine, RiFilePdfLine, RiListOrdered, RiTextWrap, RiFileCopyLine } from '@remixicon/vue'
import GButton from '../../ui/basic/GButton.vue'
import { isRenderableMediaType, tryDecompressContent } from '../../../utils/httpRawFormatter'

// Props
const props = defineProps<{
  content: string
  rawBody?: string
  contentType?: string
  headers?: Record<string, string>
  isRequest?: boolean  // 新增：用于区分是请求还是响应
}>()

// 响应式数据
const viewMode = ref<'iframe' | 'source'>('iframe')
const showLineNumbers = ref(true)
const wordWrap = ref(false)
const previewFrame = ref<HTMLIFrameElement>()
const imageElement = ref<HTMLImageElement>()
const zoomLevel = ref(1)
const imageLoaded = ref(false)
const imageError = ref(false)
const pdfLoadError = ref(false)

// 计算属性
const renderInfo = computed(() => {
  // 优先使用传入的 props
  if (props.contentType && props.rawBody) {
    return {
      contentType: props.contentType,
      size: new TextEncoder().encode(props.rawBody).length
    }
  }
  
  // 回退到从content中解析
  if (!props.content) return null
  
  // 尝试从HTTP响应中提取Content-Type
  const lines = props.content.split('\n')
  let contentType = 'text/html'
  let bodyStartIndex = -1
  
  // 查找响应头中的Content-Type
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase()
    if (line.startsWith('content-type:')) {
      contentType = line.split(':')[1].trim()
    }
    if (line.trim() === '') {
      bodyStartIndex = i + 1
      break
    }
  }
  
  // 计算响应体大小
  const body = bodyStartIndex >= 0 ? lines.slice(bodyStartIndex).join('\n') : props.content
  const size = new TextEncoder().encode(body).length
  
  return {
    contentType,
    size
  }
})

const isRenderableContent = computed(() => {
  // 对于请求报文，由于不包含HTML/图片等可渲染内容，不应该使用iframe预览
  if (props.isRequest) {
    return false
  }
  
  if (!renderInfo.value) {
    // 如果没有renderInfo但有content，对于响应消息才尝试渲染
    if (props.content && !props.isRequest) {
      return true
    }
    return false
  }
  
  const contentType = renderInfo.value.contentType.toLowerCase()
  const { isRenderable } = isRenderableMediaType(contentType)
  
  // 检查是否是可以渲染的内容类型（包括新的媒体类型）
  return isRenderable || 
         contentType.includes('text/html') || 
         contentType.includes('application/xhtml') ||
         contentType.includes('text/xml') ||
         contentType.includes('application/xml') ||
         contentType.includes('text/css') ||
         contentType.includes('application/javascript') ||
         contentType.includes('text/javascript') ||
         contentType.includes('text/plain') ||
         contentType.includes('application/json')
})

const isImageContent = computed(() => {
  if (!renderInfo.value) return false
  const contentType = renderInfo.value.contentType.toLowerCase()
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  console.log('媒体类型检测:', { contentType, isRenderable, mediaType })
  return isRenderable && mediaType === 'image'
})

const isVideoContent = computed(() => {
  if (!renderInfo.value) return false
  const contentType = renderInfo.value.contentType.toLowerCase()
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  return isRenderable && mediaType === 'video'
})

const isAudioContent = computed(() => {
  if (!renderInfo.value) return false
  const contentType = renderInfo.value.contentType.toLowerCase()
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  return isRenderable && mediaType === 'audio'
})

const isPdfContent = computed(() => {
  if (!renderInfo.value) return false
  const contentType = renderInfo.value.contentType.toLowerCase()
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  return isRenderable && mediaType === 'pdf'
})

const isHtmlContent = computed(() => {
  if (!renderInfo.value) return false
  const contentType = renderInfo.value.contentType.toLowerCase()
  return contentType.includes('text/html') || 
         contentType.includes('application/xhtml') ||
         contentType.includes('text/xml') ||
         contentType.includes('application/xml')
})

const responseBody = computed(() => {
  // 优先使用传入的原始响应体
  if (props.rawBody) {
    return processResponseBodyDecoding(props.rawBody, props.contentType)
  }
  
  // 回退到从content中解析
  if (!props.content) {
    return ''
  }
  
  const lines = props.content.split('\n')
  let bodyStartIndex = -1
  
  // 查找空行，标识响应体开始
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '') {
      bodyStartIndex = i + 1
      break
    }
  }
  
  // 如果找到了body开始位置
  if (bodyStartIndex >= 0 && bodyStartIndex < lines.length) {
    const bodyLines = lines.slice(bodyStartIndex)
    
    // 对于图片等二进制数据，如果body部分只有一行且看起来像base64，直接返回
    if (bodyLines.length === 1 && /^[A-Za-z0-9+/]*={0,2}$/.test(bodyLines[0].trim())) {
      return bodyLines[0]
    }
    const rawBody = bodyLines.join('\n')
    return processResponseBodyDecoding(rawBody, props.contentType)
  }
  
  // 如果没有找到body分隔符，对于请求消息可能整个内容就是可渲染的
  return processResponseBodyDecoding(props.content, props.contentType)
})

// 响应体解码处理函数 - 集成gzip解压缩
const processResponseBodyDecoding = (body: string, contentType?: string) => {
  if (!body || typeof body !== 'string') return body
  
  console.log('🔧 开始处理响应体解码:', {
    bodyLength: body.length,
    contentType,
    firstChars: body.substring(0, 50)
  })
  
  const type = contentType?.toLowerCase() || ''
  
  // 使用增强的gzip解压缩功能
  try {
    const decodedBody = tryDecompressContent(body, type, '')
    if (decodedBody !== body) {
      console.log('✅ 内容解压缩成功')
      return decodedBody
    }
  } catch (error) {
    console.warn('⚠️ 内容解压缩失败:', error)
  }
  
  // 如果内容还是看起来像乱码，尝试其他解码方式  
  if (body.includes('♦') || body.includes('►') || /[^\x20-\x7E\r\n\t]/.test(body.substring(0, 100))) {
    console.log('🔍 检测到乱码字符，尝试其他解码方式')
    
    try {
      // 尝试Base64解码
      if (/^[A-Za-z0-9+/]*={0,2}$/.test(body.trim())) {
        const decoded = atob(body)
        console.log('✅ Base64解码成功')
        return decoded
      }
      
      // 尝试URL解码
      const decoded = decodeURIComponent(body)
      console.log('✅ URL解码成功')
      return decoded
    } catch (e) {
      console.warn('⚠️ 其他解码方式失败:', e)
      
      // 如果是JavaScript或CSS文件，提供友好提示
      if (type.includes('javascript') || type.includes('css')) {
        return `/* 内容可能被gzip压缩，无法直接显示 */\n/* 原始内容长度: ${body.length} 字符 */\n/* Content-Type: ${contentType} */\n\n/* 如需查看原始内容，请使用二进制编辑器或专用工具 */\n\n${body.substring(0, 200)}...`
      }
    }
  }
  
  return body
}

const sanitizedContent = computed(() => {
  if (!isRenderableContent.value) {
    return ''
  }
  
  let content = responseBody.value
  
  if (!content) {
    return ''
  }
  
  // 检查是否是纯文本内容（如HTTP报文）
  const contentType = renderInfo.value?.contentType?.toLowerCase() || ''
  const isPlainText = !contentType.includes('text/html') && 
                     !contentType.includes('application/xhtml') &&
                     !contentType.includes('text/xml') &&
                     !contentType.includes('application/xml')
  
  if (isPlainText) {
    // 对于纯文本内容（如HTTP请求报文），包装在<pre>标签中保持格式
    const escapedContent = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
    
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      margin: 0;
      padding: 16px;
      font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
      font-size: 13px;
      line-height: 1.4;
      background: #ffffff;
      color: #374151;
    }
    .http-message {
      white-space: pre-wrap;
      word-break: break-all;
      margin: 0;
    }
  </style>
</head>
<body>
  <pre class="http-message">${escapedContent}</pre>
</body>
</html>`
  }
  
  // 对于HTML内容，进行基本的XSS防护
  content = content.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
  content = content.replace(/javascript:/gi, '')
  content = content.replace(/on\w+\s*=/gi, '')
  
  return content
})

const lineCount = computed(() => {
  return responseBody.value.split('\n').length
})

const charCount = computed(() => {
  return responseBody.value.length
})

const highlightedSource = computed(() => {
  // 简单的HTML语法高亮
  let content = escapeHtml(responseBody.value)
  
  // HTML标签高亮
  content = content.replace(/(&lt;\/?[^&gt;]+&gt;)/g, '<span class="html-tag">$1</span>')
  
  // HTML属性高亮
  content = content.replace(/(\w+)=(&quot;[^&quot;]*&quot;)/g, '<span class="html-attr">$1</span>=<span class="html-value">$2</span>')
  
  // 注释高亮
  content = content.replace(/(&lt;!--.*?--&gt;)/gs, '<span class="html-comment">$1</span>')
  
  return content
})

const mediaDataUrl = computed(() => {
  if (!isImageContent.value && !isVideoContent.value && !isAudioContent.value && !isPdfContent.value) return ''
  
  const contentType = renderInfo.value?.contentType || 'image/png'
  const body = responseBody.value
  
  // 添加详细的调试信息
  console.log('HttpRenderView - 图片数据处理:', {
    contentType,
    bodyType: typeof body,
    bodyLength: body?.length,
    isBase64: /^[A-Za-z0-9+/]*={0,2}$/.test(String(body).trim()),
    preview: String(body).substring(0, 100),
    bodyPreviewBytes: body ? Array.from(body.substring(0, 20)).map(c => c.charCodeAt(0)) : [],
    dataSource: props.rawBody ? 'rawBody prop' : 'parsed from content',
    hasRawBody: Boolean(props.rawBody),
    hasContentType: Boolean(props.contentType)
  })
  
  // 如果已经是完整的data URL
  if (body.startsWith('data:')) {
    return body
  }
  
  // 对于图片数据，responseBody应该已经是base64编码的数据（由于新的智能解码函数）
  try {
    // 检查是否是有效的base64数据
    if (/^[A-Za-z0-9+/]*={0,2}$/.test(body.trim())) {
      return `data:${contentType};base64,${body}`
    }
    
    // 如果不是base64，数据可能已经损坏，不要尝试重新编码
    console.warn('图片数据不是有效的base64格式，可能已经损坏')
    return ''
  } catch (error) {
    console.warn('图片数据解析失败:', error)
    return ''
  }
})

// 方法
const escapeHtml = (text: string): string => {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

const formatSize = (bytes: number): string => {
  if (bytes === 0) return '0 B'
  
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

const refreshRender = () => {
  if (previewFrame.value) {
    previewFrame.value.contentWindow?.location.reload()
  }
}

const openInNewTab = () => {
  const newWindow = window.open('', '_blank')
  if (newWindow) {
    newWindow.document.write(sanitizedContent.value)
    newWindow.document.close()
  }
}

const saveAsFile = () => {
  const blob = new Blob([responseBody.value], { 
    type: renderInfo.value?.contentType || 'text/html' 
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `response-${Date.now()}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const toggleLineNumbers = () => {
  showLineNumbers.value = !showLineNumbers.value
}

const toggleWordWrap = () => {
  wordWrap.value = !wordWrap.value
}

const copySource = async () => {
  try {
    await navigator.clipboard.writeText(responseBody.value)
    console.log('Source code copied to clipboard')
  } catch (err) {
    console.error('Failed to copy source code:', err)
  }
}

const onFrameLoad = () => {
  console.log('Preview frame loaded')
}

const onImageLoad = () => {
  imageLoaded.value = true
  imageError.value = false
  console.log('Image loaded successfully')
}

const onImageError = () => {
  imageLoaded.value = false
  imageError.value = true
  console.error('Failed to load image')
}

const onMediaError = (event: Event) => {
  console.error('媒体文件加载失败:', event)
  // 可以在这里添加错误提示
}

const onPdfError = (event: Event) => {
  console.error('PDF文件加载失败:', event)
  pdfLoadError.value = true
}

const zoomIn = () => {
  zoomLevel.value = Math.min(zoomLevel.value * 1.2, 5)
}

const zoomOut = () => {
  zoomLevel.value = Math.max(zoomLevel.value / 1.2, 0.1)
}

const resetZoom = () => {
  zoomLevel.value = 1
}

const handleWheel = (event: WheelEvent) => {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault()
    if (event.deltaY > 0) {
      zoomOut()
    } else {
      zoomIn()
    }
  }
}

// 智能选择初始显示模式
const getInitialViewMode = (): 'iframe' | 'source' => {
  // 对于请求报文，直接使用源码模式
  if (props.isRequest) {
    return 'source'
  }
  
  // 对于响应报文，如果不可渲染，也使用源码模式
  if (!isRenderableContent.value) {
    return 'source'
  }
  
  // 其他情况使用iframe预览模式
  return 'iframe'
}

// 自动切换到合适的模式
onMounted(() => {
  viewMode.value = getInitialViewMode()
})

// 监听内容变化，自动调整模式
watch([isRenderableContent, () => props.isRequest], () => {
  const shouldUseSource = props.isRequest || !isRenderableContent.value
  if (shouldUseSource && viewMode.value === 'iframe') {
    viewMode.value = 'source'
  }
})

// 监听props变化，重新评估显示模式
watch(() => [props.content, props.rawBody, props.contentType, props.isRequest], () => {
  const newMode = getInitialViewMode()
  if (newMode === 'source' && viewMode.value === 'iframe') {
    viewMode.value = 'source'
  }
}, { immediate: true })
</script>

<style scoped>
.http-render-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #e5e7eb;
  background: #f9fafb;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.view-mode-controls {
  display: flex;
  gap: 0.25rem;
}

.mode-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  font-size: 0.75rem;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.mode-btn:hover {
  color: #374151;
  border-color: #9ca3af;
}

.mode-btn.active {
  color: #3b82f6;
  border-color: #3b82f6;
  background: #dbeafe;
}

.mode-btn svg {
  flex-shrink: 0;
}

.info-display {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.75rem;
  color: #6b7280;
}

.content-type {
  background: #f3f4f6;
  padding: 0.25rem 0.5rem;
  border-radius: 3px;
  font-family: monospace;
}

.content-size {
  font-weight: 500;
}

.tool-btn {
  width: 2rem;
  height: 2rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.tool-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f3f4f6;
}

.content-wrapper {
  flex: 1;
  overflow: hidden;
}

.iframe-container {
  height: 100%;
  position: relative;
}

.not-renderable {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #6b7280;
  text-align: center;
  padding: 2rem;
}

.not-renderable svg {
  margin-bottom: 1rem;
}

.not-renderable h3 {
  margin: 0 0 0.5rem 0;
  color: #374151;
}

.not-renderable p {
  margin: 0 0 1.5rem 0;
}

.switch-btn {
  padding: 0.5rem 1rem;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.switch-btn:hover {
  background: #2563eb;
}

.preview-frame {
  width: 100%;
  height: 100%;
  border: none;
  background: white;
}

.image-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #f8fafc;
}

.image-controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: white;
  border-bottom: 1px solid #e5e7eb;
}

.image-btn {
  width: 2rem;
  height: 2rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  font-size: 0.875rem;
}

.image-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f3f4f6;
}

.zoom-level {
  font-size: 0.875rem;
  color: #6b7280;
  font-weight: 500;
  margin-left: 0.5rem;
}

.image-wrapper {
  flex: 1;
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: 
    linear-gradient(45deg, #f1f5f9 25%, transparent 25%), 
    linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), 
    linear-gradient(45deg, transparent 75%, #f1f5f9 75%), 
    linear-gradient(-45deg, transparent 75%, #f1f5f9 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
}

.rendered-image {
  max-width: none;
  max-height: none;
  border-radius: 4px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  transition: transform 0.2s ease;
  cursor: grab;
}

.rendered-image:active {
  cursor: grabbing;
}

.source-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.source-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid #e5e7eb;
  background: #f8fafc;
}

.source-info {
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: #6b7280;
}

.source-controls {
  display: flex;
  gap: 0.25rem;
}

.source-btn {
  width: 1.75rem;
  height: 1.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  cursor: pointer;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  font-size: 0.75rem;
}

.source-btn:hover {
  color: #374151;
  border-color: #9ca3af;
}

.source-btn.active {
  color: #3b82f6;
  border-color: #3b82f6;
  background: #dbeafe;
}

.source-content-wrapper {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.line-numbers {
  background: #f8fafc;
  border-right: 1px solid #e2e8f0;
  padding: 0.75rem 0.5rem;
  user-select: none;
  min-width: 60px;
  text-align: right;
  overflow: hidden;
}

.line-number {
  line-height: 1.5;
  color: #9ca3af;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.75rem;
}

.source-content {
  flex: 1;
  margin: 0;
  padding: 0.75rem;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  white-space: pre;
  overflow: auto;
  background: white;
  color: #374151;
}

.source-content.with-line-numbers {
  padding-left: 1rem;
}

.source-content.word-wrap {
  white-space: pre-wrap;
  word-break: break-all;
}

/* 语法高亮样式 */
:deep(.html-tag) {
  color: #dc2626;
  font-weight: 600;
}

:deep(.html-attr) {
  color: #059669;
}

:deep(.html-value) {
  color: #3b82f6;
}

:deep(.html-comment) {
  color: #6b7280;
  font-style: italic;
}
</style>