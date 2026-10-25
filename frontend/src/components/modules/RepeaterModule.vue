<template>
  <div class="repeater-module">
    <!-- 使用可拖拽重放器布局 -->
    <ResizableRepeaterLayout>
      <!-- 左上：原始请求列表 -->
      <template #original-requests>
        <div class="manager-section original-section">
          <div class="section-header">
            <span class="section-title">重放发送请求</span>
            <div class="section-actions">
              <button class="action-btn" @click="deleteSelectedOriginal">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
          </div>
          <div class="section-content">
            <OriginalRequestList 
              :requests="originalRequests"
              :selected-id="selectedOriginalId"
              @select="handleSelectOriginal"
              @filter-change="handleOriginalFilter"
              @delete-selected="handleDeleteOriginalRequests"
            />
          </div>
        </div>
      </template>

      <!-- 左下：重放历史列表 -->
      <template #replay-history>
        <div class="manager-section history-section">
          <div class="section-header">
            <span class="section-title">请求重放历史</span>
            <div class="section-actions">
              <button class="action-btn" @click="clearHistory">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
          </div>
          <div class="section-content">
            <ReplayHistoryList 
              :history="replayHistory"
              :selected-id="selectedHistoryId"
              @select="handleSelectHistory"
              @filter-change="handleHistoryFilter"
              @replay-again="handleReplayAgain"
              @compare="handleCompare"
              @delete-item="handleDeleteHistory"
            />
          </div>
        </div>
      </template>

      <!-- 右侧：请求/响应查看区域 -->
      <template #content>
        <div class="repeater-content-panel">
          <div class="panel-header">
            <h3 class="panel-title">
              <RiCodeLine size="18" class="mr-2" />
              请求/响应详情
            </h3>
            <div class="panel-actions" v-if="selectedRepeaterRequest">
              <button class="action-btn primary" @click="replayRequest">
                <RiPlayLine size="16" class="mr-1" />
                重放请求
              </button>
              <button class="action-btn" @click="copyRequest">
                <RiFileCopyLine size="16" class="mr-1" />
                复制
              </button>
            </div>
          </div>
          
          <div class="panel-content">
            <!-- 复用现有的重放器内容面板组件 -->
            <RepeaterContentPanel 
              v-if="selectedRepeaterRequest"
              :selected-request="selectedRepeaterRequest"
              :selected-response="selectedRepeaterResponse"
              @replay="handleReplayRequest"
              @update-request="handleUpdateRequest"
              @replay-completed="handleReplayCompleted"
            />
            <div v-else class="empty-state">
              <RiCursorLine size="64" class="text-gray-400 mb-4" />
              <p class="text-gray-500">请选择一个请求查看详情</p>
            </div>
          </div>
        </div>
      </template>
    </ResizableRepeaterLayout>

    <!-- 对比差异弹窗 -->
    <GModal 
      v-model="showDiffDialog"
      title="响应对比"
      size="large"
      :width="1000"
      :height="600"
    >
      <DiffViewer
        :original-text="diffData.originalText"
        :new-text="diffData.modifiedText"
      />
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, watch } from 'vue'
import ResizableRepeaterLayout from '@/components/layout/ResizableRepeaterLayout.vue'
import OriginalRequestList from '@/components/repeater/OriginalRequestList.vue'
import ReplayHistoryList from '@/components/repeater/ReplayHistoryList.vue'
import RepeaterContentPanel from '@/components/repeater/RepeaterContentPanel.vue'
import DiffViewer from '@/components/common/DiffViewer.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { RiDeleteBinLine, RiCodeLine, RiPlayLine, RiFileCopyLine, RiCursorLine } from '@remixicon/vue'

// 重放器数据
const originalRequests = ref<RequestItem[]>([])
const replayHistory = ref<any[]>([])
const selectedOriginalId = ref<string | number | null>(null)
const selectedHistoryId = ref<string | number | null>(null)
const selectedRepeaterRequest = ref<RequestItem | null>(null)
const selectedRepeaterResponse = ref<any | null>(null)

// 对比差异弹窗
const showDiffDialog = ref(false)
const diffData = reactive({
  originalText: '',
  modifiedText: '',
  originalLabel: '原始响应',
  modifiedLabel: '重放响应'
})

// 本地存储键
const REPEATER_STORAGE_KEY = 'goditing_repeater_data'

// 数据持久化方法
const saveRepeaterData = () => {
  const data = {
    originalRequests: originalRequests.value,
    replayHistory: replayHistory.value,
    selectedOriginalId: selectedOriginalId.value,
    selectedHistoryId: selectedHistoryId.value,
    timestamp: Date.now()
  }
  localStorage.setItem(REPEATER_STORAGE_KEY, JSON.stringify(data))
}

const loadRepeaterData = () => {
  try {
    const stored = localStorage.getItem(REPEATER_STORAGE_KEY)
    if (stored) {
      const data = JSON.parse(stored)
      originalRequests.value = data.originalRequests || []
      replayHistory.value = data.replayHistory || []
      selectedOriginalId.value = data.selectedOriginalId || null
      selectedHistoryId.value = data.selectedHistoryId || null
      console.log('重放器模块 - 已恢复数据:', {
        originalRequests: originalRequests.value.length,
        replayHistory: replayHistory.value.length
      })
    }
  } catch (error) {
    console.error('重放器模块 - 恢复数据失败:', error)
  }
}

// 从后端同步重放历史数据
const syncReplayHistoryFromBackend = async () => {
  try {
    const backendHistory = await ipcApiService.getReplayHistory({ 
      project_id: 1,
      limit: 1000
    })
    
    if (backendHistory && backendHistory.length > 0) {
      // 合并本地和后端数据，去重
      const localBackendIds = new Set(replayHistory.value.map(item => item.backendId).filter(Boolean))
      const localIds = new Set(replayHistory.value.map(item => item.id))
      
      const newHistoryItems = backendHistory.filter(item => {
        return !localBackendIds.has(item.id) && !localIds.has(item.id)
      }).map(item => ({
        ...item,
        id: item.id.toString(),
        backendId: item.id,
      }))
      
      if (newHistoryItems.length > 0) {
        replayHistory.value = [...newHistoryItems, ...replayHistory.value]
        saveRepeaterData()
      }
    }
  } catch (error) {
    console.warn('重放器模块 - 同步后端历史失败:', error)
  }
}

// 事件处理方法
const handleSelectOriginal = (request: RequestItem) => {
  selectedOriginalId.value = request.id
  selectedRepeaterRequest.value = request
  
  // 处理原始请求的响应数据
  if (request.responseBody || request.statusCode) {
    let decodedResponseBody = request.responseBody
    if (request.responseBody && typeof request.responseBody === 'string') {
      try {
        const isLikelyBase64 = (str: string) => {
          if (str.length % 4 !== 0) return false
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
          if (str.includes('<') || str.includes('{') || str.includes('http')) return false
          return true
        }
        
        if (isLikelyBase64(request.responseBody)) {
          decodedResponseBody = atob(request.responseBody)
        }
      } catch (error) {
        console.warn('重放器模块 - base64解码失败:', error)
      }
    }
    
    selectedRepeaterResponse.value = {
      statusCode: request.statusCode,
      responseHeaders: request.responseHeaders,
      responseBody: decodedResponseBody,
      headers: request.responseHeaders,
      body: decodedResponseBody
    }
  } else {
    selectedRepeaterResponse.value = null
  }
}

const handleSelectHistory = (item: any) => {
  selectedHistoryId.value = item.id
  selectedRepeaterRequest.value = item.request || item
  
  if (item.response) {
    let decodedResponseBody = item.response.body
    if (item.response.body && typeof item.response.body === 'string') {
      try {
        const isLikelyBase64 = (str: string) => {
          if (str.length % 4 !== 0) return false
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
          if (str.includes('<') || str.includes('{') || str.includes('http')) return false
          return true
        }
        
        if (isLikelyBase64(item.response.body)) {
          decodedResponseBody = atob(item.response.body)
        }
      } catch (error) {
        console.warn('重放器模块 - base64解码失败:', error)
      }
    }
    
    selectedRepeaterResponse.value = {
      statusCode: item.response.statusCode,
      responseHeaders: item.response.headers,
      responseBody: decodedResponseBody,
      headers: item.response.headers,
      body: decodedResponseBody
    }
  } else {
    selectedRepeaterResponse.value = null
  }
}

const handleOriginalFilter = (filter: any) => {
  console.log('重放器模块 - 原始请求过滤:', filter)
}

const handleDeleteOriginalRequests = (requestIds: (string | number)[]) => {
  originalRequests.value = originalRequests.value.filter(
    request => !requestIds.includes(request.id)
  )
  
  if (selectedOriginalId.value && requestIds.includes(selectedOriginalId.value)) {
    selectedOriginalId.value = null
    selectedRepeaterRequest.value = null
    selectedRepeaterResponse.value = null
  }
  
  saveRepeaterData()
}

const handleHistoryFilter = (filter: any) => {
  console.log('重放器模块 - 历史记录过滤:', filter)
}

const handleReplayAgain = async (item: any) => {
  // 重新重放历史记录中的请求
  console.log('重放器模块 - 重新重放:', item)
  // 这里可以复用现有的重放逻辑
}

const handleCompare = async (item: any) => {
  console.log('重放器模块 - 对比差异:', item)
  
  // 获取原始响应和重放响应
  let originalResponse = ''
  let modifiedResponse = ''
  
  if (item.originalId) {
    const localOriginalRequest = originalRequests.value.find(req => req.id == item.originalId)
    if (localOriginalRequest && localOriginalRequest.responseBody) {
      originalResponse = typeof localOriginalRequest.responseBody === 'string' 
        ? localOriginalRequest.responseBody 
        : JSON.stringify(localOriginalRequest.responseBody, null, 2)
    }
  }
  
  if (item.response && item.response.body) {
    modifiedResponse = typeof item.response.body === 'string' 
      ? item.response.body 
      : JSON.stringify(item.response.body, null, 2)
  }
  
  diffData.originalText = originalResponse || '无原始响应数据'
  diffData.modifiedText = modifiedResponse || '无重放响应数据'
  diffData.originalLabel = `原始响应 (${item.method || 'GET'} ${item.url || ''})`
  diffData.modifiedLabel = `重放响应 (${formatTime(item.replayTime)})`
  
  showDiffDialog.value = true
}

const handleDeleteHistory = async (item: any) => {
  console.log('重放器模块 - 删除历史记录:', item)
  
  const index = replayHistory.value.findIndex(record => record.id === item.id)
  if (index > -1) {
    replayHistory.value.splice(index, 1)
  }
  
  saveRepeaterData()
}

const handleReplayRequest = async (request: RequestItem) => {
  console.log('重放器模块 - 重放请求:', request)
}

const handleUpdateRequest = (request: RequestItem) => {
  selectedRepeaterRequest.value = request
}

const handleReplayCompleted = (result: any) => {
  console.log('重放器模块 - 重放完成:', result)
  
  const historyRecord = {
    id: Date.now().toString(),
    originalRequest: selectedRepeaterRequest.value,
    replayTime: new Date().toISOString(),
    request: selectedRepeaterRequest.value,
    method: selectedRepeaterRequest.value?.method || 'GET',
    url: selectedRepeaterRequest.value ? `${selectedRepeaterRequest.value.host}${selectedRepeaterRequest.value.path}` : '',
    statusCode: result?.response?.statusCode || result?.response?.status || 0,
    responseTime: result?.responseTime || 0,
    duration: result?.responseTime || 0,
    success: result?.success !== false,
    error: result?.error || null,
    response: result?.response || null
  }
  
  replayHistory.value.unshift(historyRecord)
  selectedHistoryId.value = historyRecord.id
  saveRepeaterData()
}

// 工具栏方法
const deleteSelectedOriginal = () => {
  if (selectedOriginalId.value) {
    handleDeleteOriginalRequests([selectedOriginalId.value])
  }
}

const clearHistory = () => {
  if (!confirm('确定要清空重放历史吗？此操作无法撤销。')) return
  
  replayHistory.value = []
  selectedHistoryId.value = null
  selectedRepeaterResponse.value = null
  saveRepeaterData()
}

const replayRequest = () => {
  if (selectedRepeaterRequest.value) {
    handleReplayRequest(selectedRepeaterRequest.value)
  }
}

const copyRequest = async () => {
  if (!selectedRepeaterRequest.value) return
  
  try {
    const requestText = formatRequestForCopy(selectedRepeaterRequest.value)
    await navigator.clipboard.writeText(requestText)
    console.log('请求已复制到剪贴板')
  } catch (error) {
    console.error('复制请求失败:', error)
  }
}

// 工具方法
const formatRequestForCopy = (request: RequestItem): string => {
  let result = `${request.method} ${request.path} HTTP/1.1\n`
  result += `Host: ${request.host}\n`
  
  if (request.headers && typeof request.headers === 'object') {
    for (const [key, value] of Object.entries(request.headers)) {
      if (key.toLowerCase() !== 'host') {
        result += `${key}: ${value}\n`
      }
    }
  }
  
  if (request.requestBody) {
    result += `\n${request.requestBody}`
  }
  
  return result
}

const formatTime = (timestamp: Date | string) => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'
  
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  
  if (diff < 24 * 60 * 60 * 1000) {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    const seconds = String(date.getSeconds()).padStart(2, '0')
    return `${hours}:${minutes}:${seconds}`
  }
  
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}`
}

// 定义props接受外部传入的请求
interface Props {
  receivedRequests?: RequestItem[]
}

const props = withDefaults(defineProps<Props>(), {
  receivedRequests: () => []
})

// 监听接收到的请求
watch(() => props.receivedRequests, (newRequests) => {
  if (newRequests && newRequests.length > 0) {
    console.log('重放器模块 - 接收到新请求:', newRequests.length)
    
    newRequests.forEach(request => {
      const exists = originalRequests.value.find(r => r.id === request.id)
      if (!exists) {
        originalRequests.value.push({
          ...request,
          id: `repeater_${request.id}_${Date.now()}`
        })
      }
    })
    
    saveRepeaterData()
  }
}, { deep: true })

// 生命周期
onMounted(async () => {
  console.log('重放器模块初始化')
  
  // 恢复数据
  loadRepeaterData()
  
  // 从后端同步历史数据
  await syncReplayHistoryFromBackend()
  
  // 监听数据变化，自动保存
  watch([originalRequests, replayHistory], () => {
    saveRepeaterData()
  }, { deep: true })
})
</script>

<style scoped>
.repeater-module {
  @apply h-full w-full bg-gray-50;
}

.repeater-content-panel {
  @apply h-full bg-white border border-gray-200 rounded-lg overflow-hidden;
}

.panel-header {
  @apply flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200;
}

.panel-title {
  @apply text-sm font-semibold text-gray-700 flex items-center;
}

.panel-actions {
  @apply flex items-center gap-2;
}

.action-btn {
  @apply px-3 py-1 text-xs text-gray-600 bg-white border border-gray-200 rounded
         hover:text-gray-900 hover:border-gray-300 transition-colors;
}

.action-btn.primary {
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700;
}

.manager-section {
  @apply h-full flex flex-col overflow-hidden bg-white border border-gray-200 rounded-lg;
}

.section-header {
  @apply flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200;
}

.section-title {
  @apply text-xs font-semibold text-gray-700;
}

.section-actions {
  @apply flex items-center gap-1;
}

.section-content {
  @apply flex-1 overflow-hidden;
}

.panel-content {
  @apply flex-1 overflow-hidden;
}

.empty-state {
  @apply h-full flex flex-col items-center justify-center text-center;
}
</style>