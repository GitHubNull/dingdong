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

<style scoped>
.http-message-viewer {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
  border-radius: 0.5rem;
  overflow: hidden;
}

/* 标签页模式 */
.tab-layout {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.message-tabs {
  display: flex;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  padding: 0 1rem;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 1.5rem;
  border: none;
  background: none;
  color: #6b7280;
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  border-bottom: 2px solid transparent;
  transition: all 0.15s ease;
}

.tab-btn:hover {
  color: #374151;
  background: rgba(59, 130, 246, 0.1);
}

.tab-btn.active {
  color: #3b82f6;
  border-bottom-color: #3b82f6;
  background: white;
}

.status-badge {
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  margin-left: 0.25rem;
}

.message-content {
  flex: 1;
  overflow: hidden;
}

.message-section {
  height: 100%;
}

.no-response {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  text-align: center;
  padding: 2rem;
}

.no-response-icon {
  margin-bottom: 1rem;
  color: #d1d5db;
}

.no-response p {
  margin: 0.25rem 0;
}

.no-response .hint {
  font-size: 0.875rem;
  color: #9ca3af;
}

/* 水平布局模式 */
.horizontal-layout {
  height: 100%;
  display: flex;
  flex-direction: row;
}

.horizontal-layout .pane {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 200px;
}

.horizontal-layout .pane-divider {
  width: 8px;
  background: #f8fafc;
  cursor: col-resize;
  flex-shrink: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-left: 1px solid #e2e8f0;
  border-right: 1px solid #e2e8f0;
  transition: all 0.15s ease;
}

.horizontal-layout .pane-divider:hover {
  background: #e2e8f0;
}

.horizontal-layout .pane-divider:active {
  background: #cbd5e1;
}

/* 垂直布局模式 */
.vertical-layout {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.vertical-layout .pane {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 150px;
}

.vertical-layout .pane-divider {
  height: 8px;
  background: #f8fafc;
  cursor: row-resize;
  flex-shrink: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-top: 1px solid #e2e8f0;
  border-bottom: 1px solid #e2e8f0;
  transition: all 0.15s ease;
}

.vertical-layout .pane-divider:hover {
  background: #e2e8f0;
}

.vertical-layout .pane-divider:active {
  background: #cbd5e1;
}

/* 面板样式 */
.pane-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
  flex-shrink: 0;
}

.pane-content {
  flex: 1;
  overflow: hidden;
}

/* 分隔线手柄样式 */
.divider-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 0.75rem;
  transition: color 0.15s ease;
  opacity: 0.7;
}

.pane-divider:hover .divider-handle {
  color: #6b7280;
  opacity: 1;
}

.pane-divider:active .divider-handle {
  color: #374151;
}

/* 拖拽时的视觉反馈 */
.horizontal-divider.dragging {
  background: #3b82f6 !important;
}

.vertical-divider.dragging {
  background: #3b82f6 !important;
}

.horizontal-divider.dragging .divider-handle {
  color: white !important;
}

.vertical-divider.dragging .divider-handle {
  color: white !important;
}
</style>