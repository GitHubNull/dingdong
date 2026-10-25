<!--
  HTTP消息查看器组件
  显示请求和响应的详细信息，支持多种视图模式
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
          请求
        </button>
        <button 
          class="tab-btn"
          :class="{ active: activeTab === 'response' }"
          @click="setActiveTab('response')"
        >
          <RiDownloadLine size="14" />
          响应
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </button>
      </div>
      
      <!-- 消息内容 -->
      <div class="message-content">
        <!-- 请求视图 -->
        <div v-if="activeTab === 'request'" class="message-section">
          <HttpMessageSection
            v-if="request"
            :message="request"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="request"
            @copy="handleCopy"
            @download="handleDownload"
          />
        </div>
        
        <!-- 响应视图 -->
        <div v-if="activeTab === 'response'" class="message-section">
          <HttpMessageSection
            v-if="response"
            :message="response"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="response"
            @copy="handleCopy"
            @download="handleDownload"
          />
          <div v-else class="no-response">
            <RiInboxLine size="28" class="no-response-icon" />
            <p>暂无响应数据</p>
            <p class="hint">发送请求后将在此显示响应信息</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 左右分栏模式 -->
    <div v-else-if="viewMode === 'horizontal'" class="horizontal-layout">
      <div class="pane request-pane" :style="{ width: `${horizontalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>请求</span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            v-if="request"
            :message="request"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="request"
            @copy="handleCopy"
            @download="handleDownload"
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
          <span>响应</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            v-if="response"
            :message="response"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="response"
            @copy="handleCopy"
            @download="handleDownload"
          />
          <div v-else class="no-response">
            <RiInboxLine size="28" class="no-response-icon" />
            <p>暂无响应数据</p>
            <p class="hint">发送请求后将在此显示响应信息</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 上下分栏模式 -->
    <div v-else-if="viewMode === 'vertical'" class="vertical-layout">
      <div class="pane request-pane" :style="{ height: `${verticalSplit}%` }">
        <div class="pane-header">
          <RiSendPlaneLine size="14" />
          <span>请求</span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            v-if="request"
            :message="request"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="request"
            @copy="handleCopy"
            @download="handleDownload"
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
          <span>响应</span>
          <span v-if="response?.statusCode" class="status-badge" :class="getStatusClass(response.statusCode)">
            {{ response.statusCode }}
          </span>
        </div>
        <div class="pane-content">
          <HttpMessageSection
            v-if="response"
            :message="response"
            :display-mode="displayMode"
            :font-settings="fontSettings"
            type="response"
            @copy="handleCopy"
            @download="handleDownload"
          />
          <div v-else class="no-response">
            <RiInboxLine size="28" class="no-response-icon" />
            <p>暂无响应数据</p>
            <p class="hint">发送请求后将在此显示响应信息</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onUnmounted, watch } from 'vue'
import { RiSendPlaneLine, RiDownloadLine, RiInboxLine, RiArrowLeftRightLine, RiArrowUpDownLine } from '@remixicon/vue'
import HttpMessageSection from './HttpMessageSection.vue'
import type { RequestItem } from '../../services/api'
import { getStatusClass } from '../../utils/request-utils'

interface Props {
  request: RequestItem | null
  response?: RequestItem | null
  displayMode: 'raw' | 'pretty' | 'hex' | 'render'
  viewMode?: 'tabs' | 'horizontal' | 'vertical'
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
}

interface Emits {
  (e: 'copy', data: { type: 'request' | 'response', content: string }): void
  (e: 'download', data: { type: 'request' | 'response', content: string, filename: string }): void
}

const props = withDefaults(defineProps<Props>(), {
  viewMode: 'tabs'
})
const emit = defineEmits<Emits>()

// 调试日志
console.log('HttpMessageViewer - 接收到的props:', {
  hasRequest: !!props.request,
  hasResponse: !!props.response,
  responseType: typeof props.response,
  responseStatusCode: props.response?.statusCode,
  displayMode: props.displayMode,
  viewMode: props.viewMode
})

const activeTab = ref<'request' | 'response'>('request')

// 监听响应变化
watch(() => props.response, (newResponse) => {
  const body: unknown = newResponse?.body || newResponse?.responseBody
  console.log('HttpMessageViewer - 响应数据变化:', {
    hasResponse: !!newResponse,
    responseType: typeof newResponse,
    statusCode: newResponse?.statusCode,
    hasBody: !!body,
    bodyType: typeof body,
    bodyLength: typeof body === 'string' ? body.length : 0
  })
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

const handleCopy = (content: string) => {
  emit('copy', {
    type: activeTab.value,
    content
  })
}

const handleDownload = (content: string, filename: string) => {
  emit('download', {
    type: activeTab.value,
    content,
    filename
  })
}

// 组件卸载时清理事件监听器
onUnmounted(() => {
  if (isDragging.value) {
    stopDrag()
  }
})
</script>

<style scoped src="./HttpMessageViewer.styles.css"></style>