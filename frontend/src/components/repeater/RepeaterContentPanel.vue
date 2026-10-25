<!--
  重放器内容面板 - 重构后的组件
  使用模块化的小组件替代原来的983行大文件
-->
<template>
  <div class="repeater-content-panel">
    <!-- 空状态 -->
    <RepeaterEmptyState
      v-if="!selectedRequest"
      title="单击左侧请求以查看详情"
      description="选择一个请求来查看完整的请求和响应信息"
      :show-actions="true"
      @create-request="handleCreateRequest"
      @import-request="handleImportRequest"
    />
    
    <!-- 有请求时的内容 -->
    <div v-else class="request-details">
      <!-- 工具栏 -->
      <RepeaterToolbar
        :has-request="Boolean(selectedRequest)"
        :is-replaying="isReplaying"
        :view-mode="viewMode"
        :display-mode="displayMode"
        @send-request="handleSendRequest"
        @cancel-request="handleCancelRequest"
        @font-settings="handleFontSettings"
        @view-mode-change="handleViewModeChange"
        @display-mode-change="handleDisplayModeChange"
      />
      
      <!-- 消息查看器 -->
      <HttpMessageViewer
        :request="selectedRequest"
        :response="visibleResponse"
        :display-mode="displayMode"
        :view-mode="viewMode"
        :font-settings="fontSettings"
        @copy="handleCopy"
        @download="handleDownload"
      />
    </div>
    
    <!-- 字体设置弹窗 -->
    <FontSettingsDialog
      v-if="showFontSettings"
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="handleFontUpdate"
      @close="showFontSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RepeaterEmptyState from './RepeaterEmptyState.vue'
import RepeaterToolbar from './RepeaterToolbar.vue'
import HttpMessageViewer from './HttpMessageViewer.vue'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import type { RequestItem } from '../../services/api'
import { ipcApiService } from '../../services/api/ipcApiService'
import { decodeResponseBody } from '../../utils/encoding'

// Props
interface Props {
  selectedRequest?: RequestItem | null
  selectedResponse?: any | null
}

const props = defineProps<Props>()

// Emits
interface Emits {
  (e: 'replay-completed', result: any): void
}

const emit = defineEmits<Emits>()

// 状态
const isReplaying = ref(false)
const viewMode = ref<'tabs' | 'vertical' | 'horizontal'>('tabs')
const displayMode = ref<'raw' | 'pretty' | 'hex' | 'render'>('raw')
const showFontSettings = ref(false)
const currentResponse = ref<RequestItem | null>(null)
// 重放结果优先于历史原始响应
const visibleResponse = computed(() => currentResponse.value || props.selectedResponse || null)

watch(() => props.selectedRequest, () => {
  currentResponse.value = null
})

const fontSettings = ref({
  family: 'JetBrains Mono, Monaco, Consolas, monospace',
  size: 13,
  lineHeight: 1.4
})

// 事件处理
const handleSendRequest = async () => {
  if (!props.selectedRequest || isReplaying.value) return
  
  isReplaying.value = true
  try {
    console.log('发送请求:', props.selectedRequest)
    
    // 调用实际的API发送请求
    const replayConfig = {
      timeout: 30000,
      followRedirects: true,
      validateCertificates: false
    }
    
    const result = await ipcApiService.replayRequestWithConfig(props.selectedRequest, replayConfig)
    
    // 更新响应数据
    if (result && result.response) {
      const responseHeaders = result.response.headers || {}
      const contentType = responseHeaders['content-type'] || responseHeaders['Content-Type'] || ''
      const rawBody = result.response.body || result.response.data || ''
      
      console.log('重放器响应数据处理:', {
        contentType,
        rawBodyType: typeof rawBody,
        rawBodyLength: rawBody?.length,
        isBase64: /^[A-Za-z0-9+/]*={0,2}$/.test(String(rawBody).trim()),
        preview: String(rawBody).substring(0, 100)
      })
      
      currentResponse.value = {
        ...props.selectedRequest,
        statusCode: result.response.statusCode || result.response.status,
        responseHeaders: responseHeaders,
        responseBody: decodeResponseBody(rawBody, contentType)
      }
    }
    
    // 触发历史记录更新事件
    emit('replay-completed', result)
    
  } catch (error) {
    console.error('发送请求失败:', error)
    // 显示错误响应
    currentResponse.value = {
      ...props.selectedRequest,
      statusCode: 0,
      responseHeaders: {},
      responseBody: `请求失败: ${error instanceof Error ? error.message : String(error)}`
    }
  } finally {
    isReplaying.value = false
  }
}

const handleCancelRequest = () => {
  isReplaying.value = false
}

const handleFontSettings = () => {
  showFontSettings.value = true
}

const handleViewModeChange = (mode: 'tabs' | 'vertical' | 'horizontal') => {
  viewMode.value = mode
}

const handleDisplayModeChange = (mode: 'raw' | 'pretty' | 'hex' | 'render') => {
  displayMode.value = mode
}

const handleCreateRequest = () => {
  // TODO: 实现创建新请求逻辑
  console.log('创建新请求')
}

const handleImportRequest = () => {
  // TODO: 实现导入请求逻辑
  console.log('导入请求')
}

const handleFontUpdate = (settings: typeof fontSettings.value) => {
  fontSettings.value = { ...settings }
}

const handleCopy = async (data: { type: string, content: string }) => {
  try {
    await navigator.clipboard.writeText(data.content)
    // TODO: 显示成功提示
    console.log(`${data.type} 内容已复制到剪贴板`)
  } catch (error) {
    console.error('复制失败:', error)
  }
}

const handleDownload = (data: { type: string, content: string, filename: string }) => {
  const blob = new Blob([data.content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  
  const a = document.createElement('a')
  a.href = url
  a.download = data.filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.repeater-content-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
  border-radius: 0.5rem;
  overflow: hidden;
}

.request-details {
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>