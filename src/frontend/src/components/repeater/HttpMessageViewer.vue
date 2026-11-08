<!--
  HTTP消息查看器组件
  显示请求和响应的详细信息，支持多种视图模式；无数据时仍渲染完整功能界面
-->
<template>
  <div class="http-message-viewer" :class="viewMode">
    <!-- 标签页模式 -->
    <div v-if="viewMode === 'tabs'" class="tab-layout">
      <!-- 标签页导航 -->
      <div class="message-tabs">
        <button 
          class="tab-btn"
          :class="{ active: activeTab === 'request' }"
          @click="setActiveTab('request')"
        >
          <RiSendPlaneLine size="14" />
          {{ t('repeater.msgViewer.request') }}
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
        </button>
        <button 
          class="tab-btn"
          :class="{ active: activeTab === 'response' }"
          @click="setActiveTab('response')"
        >
          <RiDownloadLine size="14" />
          {{ t('repeater.msgViewer.response') }}
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </button>
      </div>
      
      <!-- 消息内容 -->
      <div class="message-content">
        <div v-if="activeTab === 'request'" class="message-section">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="emit('update-request-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            @copy="handleCopyRequest"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
          />
        </div>
        
        <div v-if="activeTab === 'response'" class="message-section">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="emit('update-response-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            @copy="handleCopyResponse"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>

    <!-- 左右分栏模式 -->
    <div v-else-if="viewMode === 'horizontal'" class="horizontal-layout">
      <div class="pane request-pane" :style="{ width: `${horizontalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>{{ t('repeater.msgViewer.request') }}</span>
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="emit('update-request-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            @copy="handleCopyRequest"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
          />
        </div>
      </div>
      
      <div 
        class="pane-divider horizontal-divider"
        @mousedown="startHorizontalDrag"
      >
        <div class="divider-handle">
          <RiArrowLeftRightLine size="14" />
        </div>
      </div>

      <div class="pane response-pane" :style="{ width: `${100 - horizontalSplit}%` }">
        <div class="pane-header">
          <RiDownloadLine size="14" />
          <span>{{ t('repeater.msgViewer.response') }}</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="emit('update-response-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            @copy="handleCopyResponse"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>

    <!-- 上下分栏模式 -->
    <div v-else-if="viewMode === 'vertical'" class="vertical-layout">
      <div class="pane request-pane" :style="{ height: `${verticalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>{{ t('repeater.msgViewer.request') }}</span>
          <span
            v-if="request?.decodedBy?.length"
            class="decode-badge"
            :title="t('repeater.msgViewer.decodedBy', { plugins: request.decodedBy.join(', ') })"
          >{{ t('repeater.msgViewer.decoded') }}</span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="request"
            type="request"
            v-model:display-mode="requestDisplayMode"
            @update-bytes="emit('update-request-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            :show-send-to-repeater="showSendToRepeater"
            :show-send-to-intruder="showSendToIntruder"
            @copy="handleCopyRequest"
            @download="handleDownloadRequest"
            @open-font-settings="emit('open-font-settings')"
            @send-to-repeater="emit('send-to-repeater', $event)"
          />
        </div>
      </div>
      
      <div 
        class="pane-divider vertical-divider"
        @mousedown="startVerticalDrag"
      >
        <div class="divider-handle">
          <RiArrowUpDownLine size="14" />
        </div>
      </div>

      <div class="pane response-pane" :style="{ height: `${100 - verticalSplit}%` }">
        <div class="pane-header">
          <RiDownloadLine size="14" />
          <span>{{ t('repeater.msgViewer.response') }}</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            :message="response ?? null"
            type="response"
            v-model:display-mode="responseDisplayMode"
            @update-bytes="emit('update-response-bytes', $event)"
            :font-settings="fontSettings"
            :readonly="readonly"
            @copy="handleCopyResponse"
            @download="handleDownloadResponse"
            @open-font-settings="emit('open-font-settings')"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, watch, onUnmounted } from 'vue'

const { t } = useI18n()
import { RiSendPlaneLine, RiDownloadLine, RiArrowLeftRightLine, RiArrowUpDownLine } from '@remixicon/vue'
import HttpMessageSection from './HttpMessageSection.vue'
import { buildMessageContent } from './composables/useMessageContent'
import { canPretty } from '../views/http/composables/usePrettyContent'
import type { RequestItem } from '../../services/api'
import { getStatusClass } from '../../utils/request-utils'

type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render'

interface Props {
  request: RequestItem | null
  response?: RequestItem | null
  viewMode?: 'tabs' | 'horizontal' | 'vertical'
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  readonly?: boolean
}

interface Emits {
  (e: 'copy', data: { type: 'request' | 'response', content: string }): void
  (e: 'download', data: { type: 'request' | 'response', content: string, filename: string }): void
  (e: 'open-font-settings'): void
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'update-request-bytes', bytes: Uint8Array): void
  (e: 'update-response-bytes', bytes: Uint8Array): void
}

const props = withDefaults(defineProps<Props>(), {
  viewMode: 'tabs',
  showSendToRepeater: false,
  showSendToIntruder: false,
  readonly: false
})
const emit = defineEmits<Emits>()

const activeTab = ref<'request' | 'response'>('request')

// 默认显示模式：内容可美化则默认美化，否则原始；永不默认渲染
const defaultDisplayMode = (
  message: RequestItem | null | undefined,
  type: 'request' | 'response'
): 'raw' | 'pretty' => {
  return canPretty(buildMessageContent(message ?? null, type)) ? 'pretty' : 'raw'
}

const requestDisplayMode = ref<'raw' | 'pretty' | 'hex'>('raw')
const responseDisplayMode = ref<DisplayMode>('raw')

// 报文切换时按内容重新取默认显示模式；字节编辑回写时保持当前视图
watch(() => props.request, (message, previous) => {
  if (previous && message?.editedByHex) return
  requestDisplayMode.value = defaultDisplayMode(message, 'request')
}, { immediate: true })

watch(() => props.response, (message, previous) => {
  if (previous && message?.editedByHex) return
  responseDisplayMode.value = defaultDisplayMode(message, 'response')
}, { immediate: true })

// 分割比例状态
const horizontalSplit = ref(50) // 左右分栏时，左边面板占用的百分比
const verticalSplit = ref(50)   // 上下分栏时，上边面板占用的百分比

// 拖拽状态
const isDragging = ref(false)
const dragType = ref<'horizontal' | 'vertical' | null>(null)
const startPosition = ref({ x: 0, y: 0 })
const startSplit = ref(0)

const setActiveTab = (tab: 'request' | 'response') => {
  activeTab.value = tab
}

// 开始水平拖拽
const startHorizontalDrag = (event: MouseEvent) => {
  isDragging.value = true
  dragType.value = 'horizontal'
  startPosition.value = { x: event.clientX, y: event.clientY }
  startSplit.value = horizontalSplit.value
  
  // 添加拖拽样式
  const divider = event.target as HTMLElement
  divider.classList.add('dragging')
  
  document.addEventListener('mousemove', handleDrag)
  document.addEventListener('mouseup', stopDrag)
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  
  event.preventDefault()
}

// 开始垂直拖拽
const startVerticalDrag = (event: MouseEvent) => {
  isDragging.value = true
  dragType.value = 'vertical'
  startPosition.value = { x: event.clientX, y: event.clientY }
  startSplit.value = verticalSplit.value
  
  // 添加拖拽样式
  const divider = event.target as HTMLElement
  divider.classList.add('dragging')
  
  document.addEventListener('mousemove', handleDrag)
  document.addEventListener('mouseup', stopDrag)
  document.body.style.cursor = 'row-resize'
  document.body.style.userSelect = 'none'
  
  event.preventDefault()
}

// 处理拖拽移动
const handleDrag = (event: MouseEvent) => {
  if (!isDragging.value || !dragType.value) return
  
  if (dragType.value === 'horizontal') {
    // 计算水平移动的百分比变化
    const container = document.querySelector('.horizontal-layout') as HTMLElement
    if (!container) return
    
    const containerWidth = container.offsetWidth
    const deltaX = event.clientX - startPosition.value.x
    const deltaPercent = (deltaX / containerWidth) * 100
    
    let newSplit = startSplit.value + deltaPercent
    
    // 限制范围在 20% 到 80% 之间
    newSplit = Math.max(20, Math.min(80, newSplit))
    horizontalSplit.value = newSplit
  } else if (dragType.value === 'vertical') {
    // 计算垂直移动的百分比变化
    const container = document.querySelector('.vertical-layout') as HTMLElement
    if (!container) return
    
    const containerHeight = container.offsetHeight
    const deltaY = event.clientY - startPosition.value.y
    const deltaPercent = (deltaY / containerHeight) * 100
    
    let newSplit = startSplit.value + deltaPercent
    
    // 限制范围在 20% 到 80% 之间
    newSplit = Math.max(20, Math.min(80, newSplit))
    verticalSplit.value = newSplit
  }
}

// 停止拖拽
const stopDrag = () => {
  // 移除拖拽样式
  const dividers = document.querySelectorAll('.pane-divider.dragging')
  dividers.forEach(divider => divider.classList.remove('dragging'))
  
  isDragging.value = false
  dragType.value = null
  
  document.removeEventListener('mousemove', handleDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

const handleCopyRequest = (content: string) => {
  emit('copy', { type: 'request', content })
}

const handleCopyResponse = (content: string) => {
  emit('copy', { type: 'response', content })
}

const handleDownloadRequest = (content: string, filename: string) => {
  emit('download', { type: 'request', content, filename })
}

const handleDownloadResponse = (content: string, filename: string) => {
  emit('download', { type: 'response', content, filename })
}

// 组件卸载时清理事件监听器
onUnmounted(() => {
  if (isDragging.value) {
    stopDrag()
  }
})
</script>

<style scoped src="./HttpMessageViewer.styles.css">.decode-badge {
  @apply ml-2 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600 border border-blue-200;
}
</style>
