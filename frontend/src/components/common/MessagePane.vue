<template>
  <div class="message-pane" :class="{ 'fullscreen': isFullscreen }" ref="messagePaneRef">
    <div class="pane-header" v-if="showHeader">
      <div class="pane-title">
        <RiMessageLine size="16" />
        <span>{{ title }}</span>
      </div>
      <div class="pane-status" v-if="status">
        <span class="status-badge" :class="statusClass">{{ status }}</span>
        <span class="time-text" v-if="timing">{{ timing }}</span>
      </div>
    </div>
    
    <div class="pane-content">
      <div class="format-header">
        <div class="format-tabs">
          <button 
            v-for="tab in formatTabs" 
            :key="tab.value"
            class="format-tab" 
            :class="{ active: activeFormat === tab.value }"
            @click="activeFormat = tab.value"
            :title="tab.tooltip || tab.label"
          >
            <component :is="resolveTabIcon(tab.icon)" size="14" />
            <span>{{ tab.label }}</span>
          </button>
        </div>
        <div class="format-tools">
          <!-- 只读状态指示器 -->
          <span v-if="readonly" class="readonly-indicator" title="只读模式">
            <RiLockLine size="14" />
            只读
          </span>

          <button class="tool-icon-btn" @click="copyContent" title="复制内容" aria-label="复制内容">
            <RiFileCopyLine size="14" />
          </button>
          <button
            class="tool-icon-btn"
            @click="formatContent"
            :disabled="readonly"
            title="格式化内容"
            aria-label="格式化内容"
          >
            <RiBrushLine size="14" />
          </button>
          <button class="tool-icon-btn" @click="triggerFontSettings" title="字体设置" aria-label="字体设置">
            <RiQuillPenLine size="14" />
          </button>
          <button class="tool-icon-btn" @click="saveToFile" title="保存到文件" aria-label="保存到文件">
            <RiDownloadLine size="14" />
          </button>
          <button class="tool-icon-btn" @click="toggleFullscreen" :title="isFullscreen ? '退出全屏' : '全屏显示'" :aria-label="isFullscreen ? '退出全屏' : '全屏显示'">
            <RiFullscreenExitLine v-if="isFullscreen" size="14" />
            <RiFullscreenLine v-else size="14" />
          </button>
        </div>
      </div>
      
      <div class="format-content">
        <div class="message-display-container">
          <!-- 格式化视图 -->
          <HttpPrettyView 
            v-if="activeFormat === 'pretty'"
            ref="httpPrettyViewRef"
            :raw-content="content || ''"
          />
          
          <!-- 原始视图 -->
          <HttpRawView 
            v-else-if="activeFormat === 'raw'"
            ref="httpRawViewRef"
            :content="content || ''"
          />
          
          <!-- 十六进制视图 -->
          <HttpHexView 
            v-else-if="activeFormat === 'hex'"
            ref="httpHexViewRef"
            :content="content || ''"
          />
          
          <!-- 渲染视图（仅响应） -->
          <HttpRenderView 
            v-else-if="activeFormat === 'render'"
            :content="content || ''"
          />
          
          <!-- 默认显示 -->
          <pre v-else class="message-display">{{ content || '暂无内容...' }}</pre>
        </div>
      </div>
      
      <!-- 搜索栏 -->
      <div class="search-bar" v-if="showSearch">
        <div class="search-input">
          <RiSearchLine size="14" class="search-input-icon" />
          <input 
            type="text" 
            :placeholder="searchPlaceholder"
            v-model="searchText"
            @input="onSearchInput"
          >
          <span class="search-results">{{ searchResults }} 个匹配</span>
        </div>
      </div>
      
      <!-- 状态栏 -->
      <div class="status-bar" v-if="showStatusBar">
        <div class="status-content">
          <!-- 请求状态信息 -->
          <div v-if="!isResponse" class="status-section">
            <div class="status-item">
              <RiPlayLine size="14" />
              <span>{{ statusInfo?.isSuccess ? '请求就绪' : '等待发送' }}</span>
            </div>
            <div v-if="statusInfo?.requestSize" class="status-item">
              <RiInformationLine size="14" />
              <span>大小: {{ formatBytes(statusInfo.requestSize) }}</span>
            </div>
            <div v-if="statusInfo?.errorMessage" class="status-item error">
              <RiErrorWarningLine size="14" />
              <span>{{ statusInfo.errorMessage }}</span>
            </div>
          </div>

          <!-- 响应状态信息 -->
          <div v-else class="status-section">
            <div v-if="statusInfo?.duration !== undefined" class="status-item">
              <RiTimeLine size="14" />
              <span>耗时: {{ statusInfo.duration.toFixed(2) }}s</span>
            </div>
            <div v-if="statusInfo?.responseSize" class="status-item">
              <RiInformationLine size="14" />
              <span>大小: {{ formatBytes(statusInfo.responseSize) }}</span>
            </div>
            <div v-if="status" class="status-item">
              <RiInformationLine size="14" />
              <span>状态: {{ status }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { Component } from 'vue'
import { RiMessageLine, RiLockLine, RiFileCopyLine, RiBrushLine, RiQuillPenLine, RiDownloadLine, RiFullscreenLine, RiFullscreenExitLine, RiSearchLine, RiPlayLine, RiInformationLine, RiErrorWarningLine, RiTimeLine, RiFileTextLine, RiCodeLine, RiHexagonLine } from '@remixicon/vue'
import HttpRawView from '@/components/views/http/HttpRawView.vue'
import HttpPrettyView from '@/components/views/http/HttpPrettyView.vue'
import HttpHexView from '@/components/views/http/HttpHexView.vue'
import HttpRenderView from '@/components/views/http/HttpRenderView.vue'

interface FormatTab {
  value: string
  label: string
  icon?: string
  tooltip?: string
}

// Props
const props = withDefaults(defineProps<{
  title?: string
  titleIcon?: string
  content?: string
  status?: string
  timing?: string
  showHeader?: boolean
  showSearch?: boolean
  searchPlaceholder?: string
  formatTabs?: FormatTab[]
  defaultFormat?: string
  isResponse?: boolean
  readonly?: boolean
  showStatusBar?: boolean
  statusInfo?: {
    isSuccess?: boolean
    duration?: number
    requestSize?: number
    responseSize?: number
    errorMessage?: string
  }
}>(), {
  title: '消息',
  showHeader: true,
  showSearch: true,
  searchPlaceholder: '搜索内容...',
  readonly: false,
  showStatusBar: false,
  formatTabs: () => [
    { 
      value: 'raw', 
      label: '原始', 
      icon: 'file-alt',
      tooltip: '显示原始内容，保持原有格式'
    },
    { 
      value: 'pretty', 
      label: '格式化', 
      icon: 'code',
      tooltip: '格式化显示，语法高亮和缩进'
    },
    { 
      value: 'hex', 
      label: '十六进制', 
      icon: 'th',
      tooltip: '十六进制视图，显示二进制数据'
    }
  ],
  defaultFormat: 'raw',
  isResponse: false
})

// 格式页签图标映射（未知名称回退为原始报文图标）
const tabIconMap: Record<string, Component> = {
  'file-alt': RiFileTextLine,
  'raw': RiFileTextLine,
  'code': RiCodeLine,
  'pretty': RiCodeLine,
  'th': RiHexagonLine,
  'hex': RiHexagonLine
}

const resolveTabIcon = (icon?: string): Component => {
  if (!icon) return RiFileTextLine
  return tabIconMap[icon] ?? RiFileTextLine
}

// 响应式数据
const activeFormat = ref(props.defaultFormat)
const searchText = ref('')
const searchResults = ref(0)
const isFullscreen = ref(false)
const messagePaneRef = ref<HTMLElement>()
const httpRawViewRef = ref<InstanceType<typeof HttpRawView>>()
const httpPrettyViewRef = ref<InstanceType<typeof HttpPrettyView>>()
const httpHexViewRef = ref<InstanceType<typeof HttpHexView>>()

// 计算属性
const statusClass = computed(() => {
  if (!props.status) return ''
  
  const status = props.status.toLowerCase()
  if (status.includes('200') || status.includes('ok')) return 'status-success'
  if (status.includes('404') || status.includes('error')) return 'status-error'
  if (status.includes('301') || status.includes('302')) return 'status-redirect'
  return 'status-info'
})


// 方法
const copyContent = async () => {
  if (!props.content) return
  
  try {
    await navigator.clipboard.writeText(props.content)
    console.log('Content copied to clipboard')
  } catch (err) {
    console.error('Failed to copy content:', err)
  }
}

const formatContent = () => {
  // 切换到格式化视图
  activeFormat.value = 'pretty'
}

const saveToFile = () => {
  if (!props.content) return
  
  const blob = new Blob([props.content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${props.title.toLowerCase()}-${Date.now()}.txt`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const toggleFullscreen = () => {
  isFullscreen.value = !isFullscreen.value
  
  if (isFullscreen.value) {
    // 进入全屏模式
    if (messagePaneRef.value) {
      messagePaneRef.value.requestFullscreen().catch(err => {
        console.warn('无法进入全屏模式:', err)
        // 如果requestFullscreen失败，使用CSS伪全屏
        document.body.classList.add('has-fullscreen-message-pane')
      })
    }
  } else {
    // 退出全屏模式
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(err => {
        console.warn('无法退出全屏模式:', err)
      })
    }
    document.body.classList.remove('has-fullscreen-message-pane')
  }
}

// 监听全屏状态变化
const handleFullscreenChange = () => {
  if (!document.fullscreenElement) {
    isFullscreen.value = false
    document.body.classList.remove('has-fullscreen-message-pane')
  }
}

// 组件挂载时添加全屏监听器

onMounted(() => {
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
  document.addEventListener('mozfullscreenchange', handleFullscreenChange)
  document.addEventListener('MSFullscreenChange', handleFullscreenChange)
})

onUnmounted(() => {
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
  document.removeEventListener('mozfullscreenchange', handleFullscreenChange)
  document.removeEventListener('MSFullscreenChange', handleFullscreenChange)
})

const onSearchInput = () => {
  // TODO: 实现搜索高亮功能
  searchResults.value = 0
  if (!searchText.value || !props.content) return
  
  const matches = props.content.match(new RegExp(searchText.value, 'gi'))
  searchResults.value = matches ? matches.length : 0
}

// 格式化字节大小
const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 导出方法供父组件调用
const triggerFontSettings = () => {
  console.log('触发字体设置，当前格式:', activeFormat.value)
  
  if (activeFormat.value === 'raw' && httpRawViewRef.value) {
    httpRawViewRef.value.triggerFontSettings()
  } else if (activeFormat.value === 'pretty' && httpPrettyViewRef.value) {
    httpPrettyViewRef.value.triggerFontSettings()
  } else if (activeFormat.value === 'hex' && httpHexViewRef.value) {
    httpHexViewRef.value.triggerFontSettings()
  } else {
    console.warn('当前视图不支持字体设置或组件未加载')
  }
}

defineExpose({
  triggerFontSettings
})
</script>

<style scoped>
.message-pane {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
}

.pane-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e5e7eb;
  font-size: 0.875rem;
}

.pane-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: #374151;
}

.pane-title svg {
  color: #6b7280;
}

.pane-status {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.status-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
}

.status-success {
  background: #dcfce7;
  color: #166534;
}

.status-error {
  background: #fef2f2;
  color: #dc2626;
}

.status-redirect {
  background: #fef3c7;
  color: #d97706;
}

.status-info {
  background: #dbeafe;
  color: #2563eb;
}

.time-text {
  color: #6b7280;
  font-size: 0.75rem;
}

.pane-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.format-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 1rem;
  background: #f9fafb;
  border-bottom: 1px solid #e5e7eb;
}

.format-tabs {
  display: flex;
  gap: 0.25rem;
}

.format-tab {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  font-size: 0.75rem;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
  min-width: 0;
  white-space: nowrap;
}

.format-tab:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f8fafc;
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.format-tab.active {
  color: #ffffff;
  border-color: #3b82f6;
  background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  transform: translateY(-1px);
}

.format-tab.active::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, transparent 100%);
  pointer-events: none;
}

.format-tab svg {
  opacity: 0.8;
  transition: opacity 0.2s ease;
}

.format-tab:hover svg,
.format-tab.active svg {
  opacity: 1;
}

.format-tab span {
  transition: all 0.2s ease;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .format-tab {
    padding: 0.375rem 0.5rem;
    font-size: 0.6875rem;
  }
  
  .format-tab span {
    display: none;
  }
  
  .format-tab svg {
    transform: scale(1.1);
  }
}

.format-tools {
  display: flex;
  gap: 0.25rem;
  align-items: center;
}

.readonly-indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  background: #fef3c7;
  color: #92400e;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  margin-right: 0.5rem;
}

.tool-icon-btn {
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

.tool-icon-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f3f4f6;
}

.format-content {
  flex: 1;
  overflow: hidden;
}

.message-display-container {
  height: 100%;
  overflow: auto;
}

.message-display {
  margin: 0;
  padding: 1rem;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  color: #374151;
  background: transparent;
  white-space: pre-wrap;
  word-break: break-all;
}

.render-view {
  padding: 1rem;
  overflow: auto;
}

.render-error {
  padding: 2rem;
  text-align: center;
  color: #6b7280;
  font-style: italic;
}

.search-bar {
  border-top: 1px solid #e5e7eb;
  padding: 0.5rem 1rem;
  background: #f9fafb;
}

.search-input {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  background: white;
}

.search-input-icon {
  color: #6b7280;
}

.search-input input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 0.875rem;
  color: #374151;
}

.search-input input::placeholder {
  color: #9ca3af;
}

.search-results {
  font-size: 0.75rem;
  color: #6b7280;
  white-space: nowrap;
}

/* 状态栏样式 */
.status-bar {
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  border-bottom-left-radius: 8px;
  border-bottom-right-radius: 8px;
}

.status-content {
  padding: 0.5rem 1rem;
}

.status-section {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: #6b7280;
}

.status-item svg {
  flex-shrink: 0;
}

.status-item.error {
  color: #dc2626;
}

.status-item .status-success {
  color: #16a34a;
}

.status-item .status-pending {
  color: #ca8a04;
}

/* 全屏模式样式 */
.message-pane.fullscreen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  background: white;
  width: 100vw !important;
  height: 100vh !important;
  max-width: 100vw !important;
  max-height: 100vh !important;
}

.message-pane.fullscreen .pane-content {
  height: calc(100vh - 120px); /* 减去header和tools的高度 */
}

.message-pane.fullscreen .format-content {
  height: calc(100% - 60px); /* 减去status-bar的高度 */
}

/* 全局样式，当有全屏MessagePane时 */
:global(body.has-fullscreen-message-pane) {
  overflow: hidden;
}

:global(body.has-fullscreen-message-pane .message-pane.fullscreen) {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  background: white;
  width: 100vw !important;
  height: 100vh !important;
}
</style>