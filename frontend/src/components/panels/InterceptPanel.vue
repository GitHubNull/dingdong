<template>
  <div class="intercept-panel">
    <!-- 顶部控制区域 -->
    <div class="intercept-header">
      <div class="header-left">
        <!-- 拦截开关 -->
        <button 
          :class="[
            'intercept-toggle',
            interceptEnabled ? 'enabled' : 'disabled'
          ]"
          @click="toggleIntercept"
        >
          <RiPauseLine v-if="interceptEnabled" size="16" class="mr-2" />
          <RiPlayLine v-else size="16" class="mr-2" />
          拦截{{ interceptEnabled ? '开启' : '关闭' }}
        </button>
        
        <!-- 状态信息 -->
        <div class="status-info">
          <span class="status-text">
            队列: {{ interceptQueue.length }} 个请求
          </span>
          <span v-if="selectedRequest" class="selected-text">
            已选中: {{ selectedRequest.method }} {{ truncateUrl(selectedRequest.url) }}
          </span>
        </div>
      </div>
      
      <div class="header-right">
        <!-- 布局切换按钮组 -->
        <div class="layout-controls">
          <button 
            :class="[
              'layout-btn',
              layoutDirection === 'vertical' ? 'active' : ''
            ]"
            @click="setLayoutDirection('vertical')"
            title="左右布局"
          >
            <RiLayoutRowLine size="16" />
          </button>
          <button 
            :class="[
              'layout-btn',
              layoutDirection === 'horizontal' ? 'active' : ''
            ]"
            @click="setLayoutDirection('horizontal')"
            title="上下布局"
          >
            <RiLayoutColumnLine size="16" />
          </button>
        </div>
        
        <!-- 分割线 -->
        <div class="divider"></div>
        
        <!-- 单个请求操作 -->
        <div class="selected-request-actions">
          <button 
            class="action-btn selected-btn" 
            @click="forwardSelected" 
            :disabled="!selectedRequestId"
            title="转发选中的请求"
          >
            <RiSendPlaneLine size="16" class="mr-1" />
            转发选中
          </button>
          
          <button 
            class="action-btn selected-btn" 
            @click="dropSelected" 
            :disabled="!selectedRequestId"
            title="丢弃选中的请求"
          >
            <RiCloseLine size="16" class="mr-1" />
            丢弃选中
          </button>
          
          <button 
            class="action-btn selected-btn" 
            @click="modifySelected" 
            :disabled="!selectedRequestId"
            title="修改选中的请求"
          >
            <RiEditLine size="16" class="mr-1" />
            修改选中
          </button>
        </div>
        
        <!-- 分割线 -->
        <div class="divider"></div>
        
        <!-- 批量操作 -->
        <button class="action-btn" @click="forwardAll" :disabled="interceptQueue.length === 0">
          <RiArrowRightLine size="16" class="mr-1" />
          转发全部
        </button>
        
        <button class="action-btn" @click="dropAll" :disabled="interceptQueue.length === 0">
          <RiDeleteBinLine size="16" class="mr-1" />
          丢弃全部
        </button>
        
        <!-- 拦截规则配置按钮 -->
        <button class="action-btn rules-btn" @click="showRulesModal = true">
          <RiFilterLine size="16" class="mr-1" />
          拦截规则
        </button>
      </div>
    </div>
    
    <!-- 主内容区域 - 可调整分割布局 -->
    <div class="intercept-content">
      <GSplitter
        :layout="layoutDirection"
        :split="splitRatio"
        :min-size="200"
        :persistent="true"
        persistent-key="intercept-panel-split"
        @resize="handleSplitResize"
        class="intercept-splitter"
      >
        <template #first>
          <!-- 拦截队列部分 -->
          <div class="queue-section">
            <div class="queue-header">
              <h4 class="queue-title">等待处理的请求</h4>
            </div>
            
            <div class="queue-list">
              <div v-if="interceptQueue.length === 0" class="empty-queue">
                <RiInboxLine size="48" class="text-gray-400 mb-3" />
                <p class="text-gray-500 text-sm">没有被拦截的请求</p>
                <p class="text-gray-400 text-xs">启用拦截后，匹配规则的请求将出现在这里</p>
              </div>
              
              <div 
                v-for="request in interceptQueue"
                :key="request.id"
                class="queue-item"
                :class="{ 
                  'selected': selectedRequestId === request.id,
                  'modified': request.is_modified 
                }"
                @click="selectRequest(request)"
              >
                <div class="item-header">
                  <span class="method-badge" :class="getMethodClass(request.method)">
                    {{ request.method }}
                  </span>
                  <RiEditLine v-if="request.is_modified" size="12" class="text-orange-500 ml-1" title="已修改" />
                </div>
                
                <div class="item-url" :title="request.url">
                  {{ request.url }}
                </div>
                
                <div class="item-footer">
                  <span class="item-time">{{ formatTime(request.timestamp) }}</span>
                  <div class="item-actions">
                    <button 
                      class="queue-action-btn modify-btn" 
                      @click.stop="modifyRequest(request.id)"
                      title="修改"
                    >
                      <RiEditLine size="12" />
                    </button>
                    <button 
                      class="queue-action-btn forward-btn" 
                      @click.stop="forwardRequest(request.id)"
                      title="转发"
                    >
                      <RiSendPlaneLine size="12" />
                    </button>
                    <button 
                      class="queue-action-btn drop-btn" 
                      @click.stop="dropRequest(request.id)"
                      title="丢弃"
                    >
                      <RiCloseLine size="12" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
        
        <template #second>
          <!-- HTTP报文查看器部分 -->
          <div class="message-section">
            <RequestMessageViewer
              :request-data="selectedRequest"
              @modify="modifyRequest"
              @forward="forwardRequest"
              @drop="dropRequest"
            />
          </div>
        </template>
      </GSplitter>
    </div>
  </div>
  
  <!-- 拦截规则配置弹窗 -->
  <InterceptRulesModal
    :visible="showRulesModal"
    :initial-rules="interceptRules"
    :initial-settings="globalSettings"
    @close="showRulesModal = false"
    @save="handleRulesSave"
    @rules-changed="handleRulesChanged"
  />
  
  <!-- 请求修改弹窗 -->
  <RequestModificationModal
    :visible="showModificationModal"
    :request-id="selectedRequestForModification"
    @close="closeModificationModal"
    @forward="handleModalForward"
  />
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { apiService } from '../../services/api'
import RequestMessageViewer from '../intercept/RequestMessageViewer.vue'
import InterceptRulesModal from '../intercept/InterceptRulesModal.vue'
import RequestModificationModal from '../intercept/RequestModificationModal.vue'
import GSplitter from '../ui/layout/GSplitter.vue'
import { useLogger } from '../../utils/logger'
import { 
  RiPauseLine, 
  RiPlayLine, 
  RiArrowRightLine, 
  RiDeleteBinLine, 
  RiFilterLine,
  RiInboxLine,
  RiEditLine,
  RiSendPlaneLine,
  RiCloseLine,
  RiLayoutRowLine,
  RiLayoutColumnLine
} from '@remixicon/vue'

// Initialize logger
const logger = useLogger()

// 拦截状态
const interceptEnabled = ref(false)
const selectedRequestId = ref<string | null>(null)
const showRulesModal = ref(false)
const showModificationModal = ref(false)
const selectedRequestForModification = ref('')

// 布局控制状态
const layoutDirection = ref<'horizontal' | 'vertical'>('horizontal')
const splitRatio = ref(50)

// 持久化存储键名
const LAYOUT_STORAGE_KEY = 'intercept-panel-layout'

// 拦截规则接口
interface InterceptRule {
  id: string
  pattern: string
  method: string
  contentType: string
  matchType: 'wildcard' | 'regex' | 'exact'
  enabled: boolean
  lastMatch?: Date
}

// 全局设置接口
interface GlobalSettings {
  interceptEnabled: boolean
  autoForward: boolean
  maxQueueSize: number
}

// 拦截请求接口
interface InterceptedRequest {
  id: string
  method: string
  url: string
  timestamp: Date
  headers: Record<string, string>
  body?: string
  requestBody?: string
  is_modified?: boolean
}

// 拦截规则和队列
const interceptRules = ref<InterceptRule[]>([])
const interceptQueue = ref<InterceptedRequest[]>([])

// 全局设置
const globalSettings = reactive<GlobalSettings>({
  interceptEnabled: true,
  autoForward: false,
  maxQueueSize: 100
})

// 计算属性
const selectedRequest = computed(() => {
  return interceptQueue.value.find(req => req.id === selectedRequestId.value) || null
})

// 方法
const toggleIntercept = async () => {
  const newEnabled = !interceptEnabled.value
  
  try {
    await apiService.toggleIntercept(newEnabled)
    interceptEnabled.value = newEnabled
    logger.info('拦截状态切换', { enabled: newEnabled })
  } catch (error) {
    logger.error('Failed to toggle intercept', { error: error instanceof Error ? error.message : error })
  }
}

const selectRequest = (request: InterceptedRequest) => {
  selectedRequestId.value = request.id
}

const modifyRequest = (requestId: string) => {
  selectedRequestForModification.value = requestId
  showModificationModal.value = true
}

const forwardRequest = async (requestId: string) => {
  try {
    await apiService.forwardInterceptedRequest(requestId)
    // 从队列中移除
    const index = interceptQueue.value.findIndex(req => req.id === requestId)
    if (index > -1) {
      interceptQueue.value.splice(index, 1)
    }
    // 如果是当前选中的请求，清除选择
    if (selectedRequestId.value === requestId) {
      selectedRequestId.value = null
    }
    logger.info('请求已转发', { requestId })
  } catch (error) {
    logger.error('Failed to forward request', { error: error instanceof Error ? error.message : error })
  }
}

const dropRequest = async (requestId: string) => {
  try {
    await apiService.dropInterceptedRequest(requestId)
    // 从队列中移除
    const index = interceptQueue.value.findIndex(req => req.id === requestId)
    if (index > -1) {
      interceptQueue.value.splice(index, 1)
    }
    // 如果是当前选中的请求，清除选择
    if (selectedRequestId.value === requestId) {
      selectedRequestId.value = null
    }
    logger.info('请求已丢弃', { requestId })
  } catch (error) {
    logger.error('Failed to drop request', { error: error instanceof Error ? error.message : error })
  }
}

const forwardAll = async () => {
  try {
    await apiService.forwardAllInterceptedRequests()
    interceptQueue.value = []
    selectedRequestId.value = null
    logger.info('所有请求已转发')
  } catch (error) {
    logger.error('Failed to forward all requests', { error: error instanceof Error ? error.message : error })
  }
}

const dropAll = async () => {
  try {
    await apiService.dropAllInterceptedRequests()
    interceptQueue.value = []
    selectedRequestId.value = null
    logger.info('所有请求已丢弃')
  } catch (error) {
    logger.error('Failed to drop all requests', { error: error instanceof Error ? error.message : error })
  }
}

const handleRulesSave = (rules: InterceptRule[], settings: GlobalSettings) => {
  interceptRules.value = rules
  Object.assign(globalSettings, settings)
  // 这里可以调用API保存规则到后端
  logger.info('拦截规则已保存', { rules, settings })
}

const handleRulesChanged = (rules: InterceptRule[]) => {
  interceptRules.value = rules
  // 实时更新规则
}

const closeModificationModal = () => {
  showModificationModal.value = false
  selectedRequestForModification.value = ''
}

const handleModalForward = (id: string, action: 'forward' | 'forward_modified' | 'drop') => {
  if (action === 'forward' || action === 'forward_modified') {
    forwardRequest(id)
  } else {
    dropRequest(id)
  }
}

// 单个请求操作方法
const forwardSelected = () => {
  if (selectedRequestId.value) {
    forwardRequest(selectedRequestId.value)
  }
}

const dropSelected = () => {
  if (selectedRequestId.value) {
    dropRequest(selectedRequestId.value)
  }
}

const modifySelected = () => {
  if (selectedRequestId.value) {
    modifyRequest(selectedRequestId.value)
  }
}

const getMethodClass = (method: string): string => {
  const classes: Record<string, string> = {
    'GET': 'method-get',
    'POST': 'method-post',
    'PUT': 'method-put',
    'DELETE': 'method-delete',
    'PATCH': 'method-patch',
    'HEAD': 'method-head',
    'OPTIONS': 'method-options'
  }
  return classes[method] || 'method-default'
}

const formatTime = (timestamp: Date): string => {
  return timestamp.toLocaleTimeString()
}

const truncateUrl = (url: string, maxLength: number = 50): string => {
  if (url.length <= maxLength) return url
  return url.substring(0, maxLength) + '...'
}

// 布局控制方法
const setLayoutDirection = (direction: 'horizontal' | 'vertical') => {
  if (layoutDirection.value !== direction) {
    layoutDirection.value = direction
    saveLayoutPreferences()
    logger.info('布局方向设置', { direction })
  }
}

const handleSplitResize = (split: number) => {
  splitRatio.value = split
  saveLayoutPreferences()
}

const saveLayoutPreferences = () => {
  try {
    const preferences = {
      direction: layoutDirection.value,
      splitRatio: splitRatio.value
    }
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(preferences))
    logger.debug('布局偏好已保存', preferences)
  } catch (error) {
    logger.error('保存布局偏好失败', { error: error instanceof Error ? error.message : error })
  }
}

const loadLayoutPreferences = () => {
  try {
    const stored = localStorage.getItem(LAYOUT_STORAGE_KEY)
    if (stored) {
      const preferences = JSON.parse(stored)
      if (preferences.direction) {
        layoutDirection.value = preferences.direction
      }
      if (preferences.splitRatio) {
        splitRatio.value = preferences.splitRatio
      }
      logger.debug('布局偏好已恢复', preferences)
    }
  } catch (error) {
    logger.warn('恢复布局偏好失败', { error: error instanceof Error ? error.message : error })
  }
}

// 生命周期
onMounted(async () => {
  try {
    // 加载布局偏好设置
    loadLayoutPreferences()
    
    // 初始化拦截状态
    const status = await apiService.getInterceptStatus()
    interceptEnabled.value = status.enabled
    
    // 加载拦截队列
    const queue = await apiService.getInterceptQueue()
    interceptQueue.value = queue.map(item => ({
      id: String(item.id),
      method: item.method,
      url: item.url,
      timestamp: new Date(item.timestamp),
      headers: item.headers || {},
      body: item.requestBody,
      requestBody: item.requestBody
    }))
    
    logger.info('拦截面板初始化完成')
  } catch (error) {
    logger.error('Failed to initialize intercept panel', { error: error instanceof Error ? error.message : error })
  }
})

onUnmounted(() => {
  // 清理资源
})
</script>

<style scoped>
.intercept-panel {
  @apply flex flex-col h-full;
}

.intercept-header {
  @apply flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50;
}

.header-left {
  @apply flex items-center gap-4;
}

.intercept-toggle {
  @apply px-4 py-2 font-medium rounded-md transition-colors flex items-center;
}

.intercept-toggle.enabled {
  @apply bg-green-600 text-white hover:bg-green-700;
}

.intercept-toggle.disabled {
  @apply bg-gray-600 text-white hover:bg-gray-700;
}

.status-info {
  @apply flex items-center gap-3;
}

.status-text {
  @apply text-sm text-gray-600;
}

.header-right {
  @apply flex items-center gap-2;
}

.selected-request-actions {
  @apply flex items-center gap-2;
}

.selected-btn {
  @apply bg-blue-50 border-blue-300 text-blue-600 hover:bg-blue-100;
}

.selected-btn:disabled {
  @apply bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed hover:bg-gray-50;
}

.selected-text {
  @apply text-sm text-blue-600 font-medium;
}

.layout-controls {
  @apply flex items-center border border-gray-300 rounded-md overflow-hidden;
}

.layout-btn {
  @apply px-3 py-2 text-sm font-medium border-0 bg-white text-gray-600 
         hover:bg-gray-50 transition-all duration-200 flex items-center;
}

.layout-btn.active {
  @apply bg-blue-50 text-blue-600;
}

.layout-btn:first-child {
  @apply border-r border-gray-300;
}

.divider {
  @apply w-px h-6 bg-gray-300;
}

.action-btn {
  @apply px-3 py-2 text-sm font-medium border border-gray-300 rounded-md
         hover:bg-gray-50 transition-colors flex items-center;
}

.rules-btn {
  @apply bg-blue-50 border-blue-300 text-blue-600 hover:bg-blue-100;
}

.intercept-content {
  @apply flex-1 overflow-hidden;
}

.intercept-splitter {
  @apply h-full;
}

.queue-section {
  @apply h-full flex flex-col border-r border-gray-200;
}

.queue-header {
  @apply p-3 border-b border-gray-200;
}

.queue-title {
  @apply text-sm font-medium text-gray-700;
}

.queue-list {
  @apply flex-1 overflow-y-auto;
}

.empty-queue {
  @apply flex flex-col items-center justify-center h-full text-center p-6;
}

.queue-item {
  @apply p-3 border-b border-gray-100 cursor-pointer hover:bg-gray-50
         transition-colors;
}

.queue-item.selected {
  @apply bg-blue-50 border-blue-200;
}

.queue-item.modified {
  @apply border-l-4 border-orange-400;
}

.item-header {
  @apply flex items-center gap-2 mb-2;
}

.method-badge {
  @apply px-2 py-1 text-xs font-bold rounded;
}

.method-get {
  @apply bg-green-100 text-green-800;
}

.method-post {
  @apply bg-blue-100 text-blue-800;
}

.method-put {
  @apply bg-orange-100 text-orange-800;
}

.method-delete {
  @apply bg-red-100 text-red-800;
}

.method-patch {
  @apply bg-purple-100 text-purple-800;
}

.method-head, .method-options {
  @apply bg-gray-100 text-gray-800;
}

.method-default {
  @apply bg-gray-100 text-gray-800;
}

.item-url {
  @apply text-sm text-gray-900 mb-2 truncate;
}

.item-footer {
  @apply flex items-center justify-between;
}

.item-time {
  @apply text-xs text-gray-500;
}

.item-actions {
  @apply flex items-center gap-1;
}

.queue-action-btn {
  @apply p-1 rounded hover:bg-gray-200 transition-colors;
}

.modify-btn {
  @apply text-blue-600 hover:text-blue-700;
}

.forward-btn {
  @apply text-green-600 hover:text-green-700;
}

.drop-btn {
  @apply text-red-600 hover:text-red-700;
}

.message-section {
  @apply h-full flex flex-col;
}
</style>