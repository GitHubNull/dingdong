<template>
  <div class="h-full flex flex-col bg-white">
    <div class="flex justify-between items-center p-3 border-b border-gray-200 bg-gray-50">
      <div class="flex items-center gap-4">
        <div class="flex border border-gray-300 rounded-lg overflow-hidden bg-white">
          <button
            class="px-3 py-2 text-sm border-r border-gray-300 transition-colors flex items-center gap-2"
            :class="viewMode === 'iframe' ? 'bg-blue-500 text-on-accent' : 'bg-white text-gray-700 hover:bg-gray-50'"
            @click="viewMode = 'iframe'"
            :title="t('request.viewer.iframePreview')"
          >
            <DdEye size="14" />
            {{ t('request.viewer.preview') }}
          </button>
          <button
            class="px-3 py-2 text-sm transition-colors flex items-center gap-2"
            :class="viewMode === 'source' ? 'bg-blue-500 text-on-accent' : 'bg-white text-gray-700 hover:bg-gray-50'"
            @click="viewMode = 'source'"
            :title="t('request.viewer.source')"
          >
            <DdCode size="14" />
            {{ t('request.viewer.sourceShort') }}
          </button>
        </div>
        <div v-if="renderInfo" class="flex gap-3">
          <span class="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">{{ renderInfo.contentType }}</span>
          <span class="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">{{ formatSize(renderInfo.size) }}</span>
        </div>
      </div>
      <div class="flex gap-1">
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="refreshRender"
          :title="t('common.refresh')"
        >
          <DdRefresh size="16" />
        </button>
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="openInNewTab"
          :title="t('request.viewer.openInNewTab')"
        >
          <DdExternalLink size="16" />
        </button>
        <button 
          class="w-8 h-8 bg-white border border-gray-300 text-gray-600 rounded transition-colors hover:bg-gray-50 hover:text-gray-800 flex items-center justify-center"
          @click="saveAsFile"
          :title="t('request.viewer.saveAsFile')"
        >
          <DdDownload size="16" />
        </button>
      </div>
    </div>

    <div class="flex-1 overflow-hidden">
      <!-- iframe预览模式 -->
      <div v-if="viewMode === 'iframe'" class="h-full">
        <div v-if="!isRenderableContent" class="h-full flex flex-col items-center justify-center text-center p-8">
          <DdWarning size="28" class="text-amber-500 mb-3" />
          <h3 class="text-lg text-gray-800 mb-2">{{ props.isRequest ? t('request.viewer.requestContent') : t('request.viewer.cannotRender') }}</h3>
          <p class="text-sm text-gray-600 mb-4 max-w-md">{{ props.isRequest ? t('request.viewer.requestAutoSwitched') : t('request.viewer.notRenderable') }}</p>
          <GButton variant="primary" @click="viewMode = 'source'">
            {{ t('request.viewer.viewSource') }}
          </GButton>
        </div>
        
        <!-- 图片渲染 -->
        <div v-else-if="isImageContent" class="h-full flex flex-col">
          <div class="flex items-center gap-2 p-3 border-b border-gray-200 bg-slate-50">
            <GButton variant="secondary" size="sm" @click="zoomIn" :title="t('request.viewer.zoomIn')">
              <DdPlus size="16" />
            </GButton>
            <GButton variant="secondary" size="sm" @click="zoomOut" :title="t('request.viewer.zoomOut')">
              <DdMinus size="16" />
            </GButton>
            <GButton variant="secondary" size="sm" @click="resetZoom" :title="t('request.viewer.resetZoom')">
              <DdRefresh size="16" />
            </GButton>
            <span class="text-sm text-gray-600 ml-2">{{ Math.round(zoomLevel * 100) }}%</span>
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
              <p class="text-center text-gray-600">{{ t('request.viewer.videoUnsupported') }}</p>
            </video>
          </div>
        </div>
        
        <!-- 音频渲染 -->
        <div v-else-if="isAudioContent" class="h-full flex flex-col items-center justify-center p-4">
          <div class="w-full max-w-2xl">
            <div class="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-6 text-center">
              <DdMusic size="28" class="text-indigo-500 mx-auto mb-2" />
              <h3 class="text-lg text-gray-800 mb-4">{{ t('request.viewer.audioFile') }}</h3>
              <audio 
                controls 
                :src="mediaDataUrl"
                class="w-full"
                @error="onMediaError"
              >
                <p class="text-gray-600">{{ t('request.viewer.audioUnsupported') }}</p>
              </audio>
            </div>
          </div>
        </div>
        
        <!-- PDF渲染 -->
        <div v-else-if="isPdfContent" class="h-full flex flex-col">
          <div v-if="pdfLoadError" class="h-full flex flex-col items-center justify-center p-4">
            <DdFilePdf size="28" class="text-red-500 mb-3" />
            <h3 class="text-lg text-gray-800 mb-2">{{ t('request.viewer.pdfDoc') }}</h3>
            <p class="text-gray-600 mb-4">{{ t('request.viewer.pdfPreviewFail') }}</p>
            <GButton variant="primary" @click="saveAsFile">
              <DdDownload size="16" />
              {{ t('request.viewer.downloadPdf') }}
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
        <div v-else-if="isHtmlContent" class="h-full flex flex-col">
          <div v-if="removedScriptCount > 0" class="render-notice" role="status">
            <DdWarning size="14" class="shrink-0" />
            <span>{{ t('request.viewer.scriptsRemovedNotice', { count: removedScriptCount }) }}</span>
          </div>
          <div class="flex-1 min-h-0">
            <iframe 
              ref="previewFrame"
              class="preview-frame"
              :srcdoc="sanitizedContent"
              sandbox="allow-same-origin allow-scripts allow-forms"
              @load="onFrameLoad"
            ></iframe>
          </div>
        </div>
      </div>

      <!-- 源代码模式 -->
      <div v-else-if="viewMode === 'source'" class="h-full flex flex-col">
        <div class="flex justify-between items-center p-2 border-b border-gray-200 bg-slate-50">
          <div class="flex gap-4 text-xs text-gray-600">
            <span>{{ t('request.viewer.lineCount', { count: lineCount }) }}</span>
            <span>{{ t('request.viewer.charCount', { count: charCount }) }}</span>
          </div>
          <div class="flex gap-1">
            <GButton 
              variant="toolbar"
              size="sm"
              @click="toggleLineNumbers"
              :class="{ 'active': showLineNumbers }"
              :title="t('request.viewer.lineNumbers')"
            >
              <DdListOrdered size="14" />
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              @click="toggleWordWrap"
              :class="{ 'active': wordWrap }"
              :title="t('request.viewer.wordWrap')"
            >
              <DdTextWrap size="14" />
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              @click="copySource"
              :title="t('request.viewer.copySource')"
            >
              <DdCopy size="14" />
            </GButton>
          </div>
        </div>
        <div class="flex-1 flex overflow-hidden">
          <div v-if="showLineNumbers" class="bg-slate-50 border-r border-slate-200 shrink-0 select-none overflow-hidden text-right py-3 pl-2 pr-1.5 min-w-[28px]">
            <div 
              v-for="line in lineCount" 
              :key="line"
              class="leading-6 text-gray-400 font-mono text-xs tabular-nums"
            >
              {{ line }}
            </div>
          </div>
          <pre 
            class="flex-1 m-0 p-3 font-mono text-sm leading-6 whitespace-pre overflow-auto bg-white text-gray-800"
            :class="{ 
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
import { useI18n } from 'vue-i18n'
import { ref, watch, onMounted } from 'vue'
import { DdCode, DdCopy, DdDownload, DdExternalLink, DdEye, DdFilePdf, DdListOrdered, DdMinus, DdMusic, DdPlus, DdRefresh, DdTextWrap, DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import { useHttpRenderData } from './composables/useHttpRenderData'
import { formatSize } from './composables/renderUtils'
import { useMessageTransfer } from '@/composables/useMessageTransfer'

// Props
const { t } = useI18n()
const { downloadText } = useMessageTransfer()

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

// 渲染数据：内容类型解析、响应体解压、媒体类型、XSS 清理、源码高亮
const {
  renderInfo,
  isRenderableContent,
  isImageContent,
  isVideoContent,
  isAudioContent,
  isPdfContent,
  isHtmlContent,
  responseBody,
  sanitizedContent,
  removedScriptCount,
  lineCount,
  charCount,
  highlightedSource,
  mediaDataUrl
} = useHttpRenderData(props)

// 方法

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

const saveAsFile = async () => {
  await downloadText({
    content: responseBody.value,
    filename: `response-${Date.now()}.html`,
    filters: [{ name: 'HTML', extensions: ['html'] }]
  })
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

<style scoped src="./HttpRenderView.styles2.css"></style>