<template>
  <div class="h-screen w-full overflow-hidden bg-gray-100">
    <div class="h-full w-full flex flex-col">
      <!-- 顶部区域 -->
      <div 
        v-if="hasPanel('top')"
        class="w-full bg-white border border-gray-200 overflow-hidden flex-shrink-0 relative transition-all duration-200"
        :style="{ height: `${regions.top.size}px` }"
        :class="{ 'drag-over': dragState.dragOverRegion === 'top' }"
        @dragover="handleDragOver($event, 'top')"
        @dragleave="handleDragLeave"
        @drop="handleDrop($event, 'top')"
      >
        <DraggablePanel
          v-for="panelId in panelLayout.top"
          :key="panelId"
          :panel-id="panelId"
          :panel-state="panelStates[panelId]"
          :is-being-dragged="dragState.draggedPanel === panelId"
          :drag-locked="dragLocked"
          @drag-start="startDrag"
          @drag-end="handleDragEnd"
          @toggle="togglePanel"
          @toggle-pin="togglePin"
        >
          <ToolbarPanel 
            v-if="panelId === 'toolbar'"
            @toggle-drag-lock="setDragLocked"
            @switch-view="handleViewSwitch"
          />
        </DraggablePanel>
      </div>

      <!-- 顶部分割器 -->
      <ResizableSplitter
        v-if="hasPanel('top') && (hasPanel('left') || hasPanel('center') || hasPanel('right'))"
        direction="vertical"
        @resize="resizeRegion('top', $event)"
      />

      <!-- 中间容器 -->
      <div class="flex flex-1 overflow-hidden" :style="{ height: `${middleHeight}px` }">
        <!-- 左侧区域 -->
        <div 
          v-if="hasPanel('left')"
          class="h-full bg-white border border-gray-200 overflow-hidden flex-shrink-0 relative transition-all duration-200"
          :style="{ width: `${regions.left.size}%` }"
          :class="{ 'drag-over': dragState.dragOverRegion === 'left' }"
          @dragover="handleDragOver($event, 'left')"
          @dragleave="handleDragLeave"
          @drop="handleDrop($event, 'left')"
        >
          <DraggablePanel
            v-for="panelId in panelLayout.left"
            :key="panelId"
            :panel-id="panelId"
            :panel-state="panelStates[panelId]"
            :is-being-dragged="dragState.draggedPanel === panelId"
            :drag-locked="dragLocked"
            @drag-start="startDrag"
            @drag-end="handleDragEnd"
            @toggle="togglePanel"
            @toggle-pin="togglePin"
          >
            <!-- 代理抓包视图的请求列表 -->
            <EnhancedRequestListPanel 
              v-if="panelId === 'requests' && currentView === 'proxy-capture'"
              key="proxy-capture-requests"
              @request-select="onRequestSelect"
              @send-to-repeater="handleSendToRepeater"
            />
            <!-- 重放器视图：左侧请求管理区域 -->
            <div v-if="panelId === 'requests' && currentView === 'repeater'" 
                 key="repeater-requests"
                 class="repeater-request-manager">
              <!-- 请求管理组件：内部包含原始请求列表（上）+ 重放历史列表（下） -->
              <div class="request-manager-content">
                <!-- 上半部分：原始请求列表 -->
                <div class="manager-section original-section">
                  <div class="section-title">重放发送请求</div>
                  <OriginalRequestList 
                    :requests="originalRequests"
                    :selected-id="selectedOriginalId"
                    @select="handleSelectOriginal"
                    @filter-change="handleOriginalFilter"
                    @delete-selected="handleDeleteOriginalRequests"
                  />
                </div>
                
                <!-- 分割线 -->
                <div class="manager-splitter"></div>
                
                <!-- 下半部分：重放历史列表 -->
                <div class="manager-section history-section">
                  <div class="section-title">请求重放历史</div>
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
            </div>
          </DraggablePanel>
        </div>

        <!-- 左侧分割器 -->
        <ResizableSplitter
          v-if="hasPanel('left') && hasPanel('center')"
          direction="horizontal"
          @resize="resizeRegion('left', $event)"
        />

        <!-- 中央区域 -->
        <div 
          v-if="hasPanel('center')"
          class="h-full bg-white border border-gray-200 overflow-auto flex-shrink-0 relative transition-all duration-200"
          :style="{ width: `${regions.center.size}%` }"
          :class="{ 'drag-over': dragState.dragOverRegion === 'center' }"
          @dragover="handleDragOver($event, 'center')"
          @dragleave="handleDragLeave"
          @drop="handleDrop($event, 'center')"
        >
          <DraggablePanel
            v-for="panelId in panelLayout.center"
            :key="panelId"
            :panel-id="panelId"
            :panel-state="panelStates[panelId]"
            :is-being-dragged="dragState.draggedPanel === panelId"
            :drag-locked="dragLocked"
            @drag-start="startDrag"
            @drag-end="handleDragEnd"
            @toggle="togglePanel"
            @toggle-pin="togglePin"
          >
            <!-- 代理抓包视图 -->
            <ContentPanel 
              v-if="panelId === 'content' && currentView === 'proxy-capture'"
              key="proxy-capture-content"
              :selected-request="selectedRequest"
            />
            <!-- 重放器视图：右侧请求/响应查看区域 -->
            <RepeaterContentPanel 
              v-if="panelId === 'content' && currentView === 'repeater'"
              key="repeater-content"
              :selected-request="selectedRepeaterRequest"
              :selected-response="selectedRepeaterResponse"
              @replay="handleReplayRequest"
              @update-request="handleUpdateRequest"
              @replay-completed="handleReplayCompleted"
            />
          </DraggablePanel>
        </div>

        <!-- 右侧分割器 -->
        <ResizableSplitter
          v-if="hasPanel('center') && hasPanel('right')"
          direction="horizontal"
          @resize="resizeRegion('right', $event)"
        />

        <!-- 右侧区域 -->
        <div 
          v-if="hasPanel('right')"
          class="h-full bg-white border border-gray-200 overflow-hidden flex-shrink-0 relative transition-all duration-200"
          :style="{ width: `${regions.right.size}%` }"
          :class="{ 
            'drag-over': dragState.dragOverRegion === 'right',
            'collapsed': regions.right.size <= 8
          }"
          @dragover="handleDragOver($event, 'right')"
          @dragleave="handleDragLeave"
          @drop="handleDrop($event, 'right')"
        >
          <DraggablePanel
            v-for="panelId in panelLayout.right"
            :key="panelId"
            :panel-id="panelId"
            :panel-state="panelStates[panelId]"
            :is-being-dragged="dragState.draggedPanel === panelId"
            :drag-locked="dragLocked"
            @drag-start="startDrag"
            @drag-end="handleDragEnd"
            @toggle="togglePanel"
            @toggle-pin="togglePin"
          >
            <ToolsPanel 
              v-if="panelId === 'tools'"
              :selected-request="selectedRequest"
              @filter-change="onFilterChange"
              @clear-requests="onClearRequests"
              @reset-layout="resetLayout"
            />
          </DraggablePanel>
        </div>
      </div>

      <!-- 底部分割器 -->
      <ResizableSplitter
        v-if="(hasPanel('left') || hasPanel('center') || hasPanel('right')) && hasPanel('bottom')"
        direction="vertical"
        @resize="resizeBottomRegion"
      />

      <!-- 底部区域 -->
      <div 
        v-if="hasPanel('bottom')"
        class="w-full bg-white border border-gray-200 overflow-hidden flex-shrink-0 relative transition-all duration-200"
        :style="{ height: `${regions.bottom.size}px` }"
        :class="{ 'drag-over': dragState.dragOverRegion === 'bottom' }"
        @dragover="handleDragOver($event, 'bottom')"
        @dragleave="handleDragLeave"
        @drop="handleDrop($event, 'bottom')"
      >
        <DraggablePanel
          v-for="panelId in panelLayout.bottom"
          :key="panelId"
          :panel-id="panelId"
          :panel-state="panelStates[panelId]"
          :is-being-dragged="dragState.draggedPanel === panelId"
          :drag-locked="dragLocked"
          @drag-start="startDrag"
          @drag-end="handleDragEnd"
          @toggle="togglePanel"
          @toggle-pin="togglePin"
        >
          <!-- 状态面板 - 在所有视图中显示 -->
          <StatusPanel v-if="panelId === 'status'" :current-view="currentView" />
        </DraggablePanel>
      </div>
    </div>
    
    <!-- 对比差异弹窗 - 使用GModal组合 -->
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
    
    <!-- 确认弹窗 -->
    <PositionedConfirmDialog
      :show="showConfirmDialog"
      :message="dialogMessage"
      :position="dialogPosition"
      :confirm-text="dialogConfirmText"
      :cancel-text="dialogCancelText"
      :placement="dialogPlacement"
      @confirm="handleConfirm"
      @cancel="handleCancel"
      @close="handleClose"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import DraggablePanel from './DraggablePanel.vue'
import ResizableSplitter from './ResizableSplitter.vue'
import ToolbarPanel from '@/components/panels/ToolbarPanel.vue'
import EnhancedRequestListPanel from '@/components/panels/EnhancedRequestListPanel.vue'
import ContentPanel from '@/components/panels/ContentPanel.vue'
import ToolsPanel from '@/components/panels/ToolsPanel.vue'
import StatusPanel from '@/components/panels/StatusPanel.vue'
import OriginalRequestList from '@/components/repeater/OriginalRequestList.vue'
import ReplayHistoryList from '@/components/repeater/ReplayHistoryList.vue'
import RepeaterContentPanel from '@/components/repeater/RepeaterContentPanel.vue'
import DiffViewer from '@/components/common/DiffViewer.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { requestsStore } from '@/stores/requests'
import PositionedConfirmDialog from '@/components/common/PositionedConfirmDialog.vue'
import { useConfirmDialog } from '@/composables/useConfirmDialog'
import { useUIStore } from '@/stores/useUIStore'

// 面板状态接口
interface PanelState {
  id: string
  title: string
  collapsed: boolean
  pinned: boolean
  component: string
  icon: string
}

// 面板布局接口
interface PanelLayout {
  top: string[]
  left: string[]
  center: string[]
  right: string[]
  bottom: string[]
}

// 区域大小接口
interface RegionSize {
  size: number
  min: number
  max: number
}

// 拖拽状态
const dragState = ref({
  isDragging: false,
  draggedPanel: null as string | null,
  dragOverRegion: null as string | null
})

// 全局拖拽锁定状态  
const dragLocked = ref(false)
// 使用全局UI store管理当前视图模式，避免状态不同步
const uiStore = useUIStore()
const currentView = computed(() => uiStore.currentView)

// 监听视图切换，确保数据刷新
watch(currentView, (newView, oldView) => {
  console.log(`视图切换: ${oldView} -> ${newView}`)
  
  // 当从重放器切换回代理抓包时，刷新请求数据
  if (oldView === 'repeater' && newView === 'proxy-capture') {
    console.log('从重放器切换回代理抓包，刷新请求数据...')
    // 触发请求数据刷新
    requestsStore.refreshRequests()
  }
})
// 容器高度
const containerHeight = ref(0)
// 对比差异弹窗状态
const showDiffDialog = ref(false)
const diffData = ref({
  originalText: '',
  modifiedText: '',
  originalLabel: '原始响应',
  modifiedLabel: '重放响应'
})

// 确认弹窗
const {
  showDialog: showConfirmDialog,
  dialogMessage,
  dialogPosition,
  dialogConfirmText,
  dialogCancelText,
  dialogPlacement,
  confirm: confirmDialog,
  handleConfirm,
  handleCancel,
  handleClose
} = useConfirmDialog()


// 区域大小配置
const regions = ref<Record<string, RegionSize>>({
  top: { size: 80, min: 60, max: 200 },
  left: { size: 25, min: 15, max: 50 },
  center: { size: 73, min: 30, max: 80 },  // 中间区域大小
  right: { size: 2, min: 2, max: 40 },    // 右侧默认约40-50px宽度
  bottom: { size: 120, min: 80, max: 300 }
})

// 面板状态
const panelStates = ref<Record<string, PanelState>>({
  toolbar: { id: 'toolbar', title: '叮咚 HTTP代理抓包工具', collapsed: false, pinned: true, component: 'toolbar', icon: 'fas fa-shield-alt' },
  requests: { id: 'requests', title: '请求列表', collapsed: false, pinned: false, component: 'requests', icon: 'fas fa-list' },
  content: { id: 'content', title: '报文内容', collapsed: false, pinned: false, component: 'content', icon: 'fas fa-code' },
  tools: { id: 'tools', title: '工具面板', collapsed: false, pinned: false, component: 'tools', icon: 'fas fa-tools' },
  status: { id: 'status', title: '状态信息', collapsed: false, pinned: false, component: 'status', icon: 'fas fa-info-circle' }
})

// 面板布局
const panelLayout = ref<PanelLayout>({
  top: ['toolbar'],
  left: ['requests'],
  center: ['content'],
  right: ['tools'],
  bottom: ['status']
})

// 选中的请求
const selectedRequest = ref<RequestItem | null>(null)

// 重放器相关数据持久化
const REPEATER_STORAGE_KEY = 'goditing_repeater_data'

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
      
      // 处理重放历史数据，确保响应体格式正确
      const processedHistory = (data.replayHistory || []).map((item: any) => {
        if (item.response && item.response.body) {
          // 如果响应体是base64编码的，确保在显示时能正确解码
          console.log('加载历史记录响应体:', {
            id: item.id,
            hasResponse: !!item.response,
            bodyType: typeof item.response.body,
            bodyLength: item.response.body ? item.response.body.length : 0,
            statusCode: item.response.statusCode,
            hasHeaders: !!item.response.headers
          })
        }
        return item
      })
      
      replayHistory.value = processedHistory
      selectedOriginalId.value = data.selectedOriginalId || null
      selectedHistoryId.value = data.selectedHistoryId || null
      console.log('已从本地存储恢复重放器数据:', {
        originalRequests: data.originalRequests?.length || 0,
        replayHistory: processedHistory.length
      })
    }
  } catch (error) {
    console.error('恢复重放器数据失败:', error)
  }
}

// 从后端同步重放历史数据
const syncReplayHistoryFromBackend = async () => {
  try {
    console.log('开始从后端同步重放历史数据...')
    
    // 调用API获取重放历史
    const backendHistory = await ipcApiService.getReplayHistory({ 
      project_id: 1,
      limit: 1000  // 获取最近1000条记录
    })
    
    if (backendHistory && backendHistory.length > 0) {
      console.log('从后端获取到重放历史:', backendHistory.length, '条记录')
      
      // 合并本地和后端数据，去重
      // 检查重复时使用backendId字段和原始ID
      const localBackendIds = new Set(replayHistory.value.map(item => item.backendId).filter(Boolean))
      const localIds = new Set(replayHistory.value.map(item => item.id))
      
      const newHistoryItems = backendHistory.filter(item => {
        // 如果后端记录的ID已经存在于本地的backendId中，则跳过
        if (localBackendIds.has(item.id)) {
          return false
        }
        // 如果后端记录的ID已经存在于本地的id中，则跳过
        if (localIds.has(item.id)) {
          return false
        }
        return true
      }).map(item => ({
        ...item,
        id: item.id.toString(), // 确保ID是字符串格式
        backendId: item.id, // 保存原始的后端ID
      }))
      
      if (newHistoryItems.length > 0) {
        console.log('发现新的重放历史记录:', newHistoryItems.length, '条')
        // 将新记录添加到开头
        replayHistory.value = [...newHistoryItems, ...replayHistory.value]
        
        // 保存到localStorage
        saveRepeaterData()
      } else {
        console.log('没有发现新的重放历史记录')
      }
    } else {
      console.log('后端没有重放历史数据')
    }
  } catch (error) {
    console.warn('从后端同步重放历史失败:', error)
    // 同步失败不影响正常使用，只是数据可能不是最新的
  }
}

// 重放器相关数据
const originalRequests = ref<RequestItem[]>([])
const replayHistory = ref<any[]>([])
const selectedOriginalId = ref<string | number | null>(null)
const selectedHistoryId = ref<string | number | null>(null)
const selectedRepeaterRequest = ref<RequestItem | null>(null)
const selectedRepeaterResponse = ref<any | null>(null)
const editableRequest = ref('')
const responseContent = ref('')

// 计算属性
const middleHeight = computed(() => {
  let height = containerHeight.value
  if (hasPanel('top')) height -= regions.value.top.size + 8 // 8px for splitter
  if (hasPanel('bottom')) height -= regions.value.bottom.size + 8 // 8px for splitter
  return Math.max(200, height)
})

// 方法
const hasPanel = (region: string): boolean => {
  return panelLayout.value[region as keyof PanelLayout].length > 0
}

const updateContainerHeight = () => {
  containerHeight.value = window.innerHeight
}

const resizeRegion = (region: string, delta: number) => {
  const regionConfig = regions.value[region]
  if (!regionConfig) return

  if (region === 'top') {
    // 顶部区域垂直调整
    const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, regionConfig.size + delta))
    regions.value[region].size = newSize
  } else {
    // 水平调整 - 需要重新计算百分比
    const currentSize = regionConfig.size
    const deltaPercent = (delta / window.innerWidth) * 100
    
    if (region === 'left') {
      const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize + deltaPercent))
      const diff = newSize - currentSize
      regions.value.left.size = newSize
      regions.value.center.size = Math.max(regions.value.center.min, regions.value.center.size - diff)
    } else if (region === 'center') {
      const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize + deltaPercent))
      const diff = newSize - currentSize
      regions.value.center.size = newSize
      regions.value.right.size = Math.max(regions.value.right.min, regions.value.right.size - diff)
    } else if (region === 'right') {
      // 当拖拽右侧边界时，直接调整右侧面板大小
      const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize - deltaPercent))
      const diff = currentSize - newSize
      regions.value.right.size = newSize
      regions.value.center.size = Math.max(regions.value.center.min, regions.value.center.size + diff)
    }
  }
}

// 专门处理底部区域的调整
const resizeBottomRegion = (delta: number) => {
  const regionConfig = regions.value.bottom
  if (!regionConfig) return
  
  // 底部区域向上拖动时delta为负值，需要反转以增大面积
  const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, regionConfig.size - delta))
  regions.value.bottom.size = newSize
}

const setDragLocked = (locked: boolean) => {
  dragLocked.value = locked
}

const handleViewSwitch = (view: string) => {
  uiStore.setCurrentView(view as any)
  console.log('主布局切换视图:', view)
}


// 拖拽相关方法
const startDrag = (event: DragEvent, panelId: string) => {
  if (dragLocked.value || panelStates.value[panelId].pinned) return
  
  dragState.value.isDragging = true
  dragState.value.draggedPanel = panelId
  
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', panelId)
  }
}

const handleDragOver = (event: DragEvent, regionId: string) => {
  if (!dragState.value.isDragging || dragLocked.value) return
  
  event.preventDefault()
  dragState.value.dragOverRegion = regionId
}

const handleDragLeave = (event: DragEvent) => {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const x = event.clientX
  const y = event.clientY
  
  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
    dragState.value.dragOverRegion = null
  }
}

const handleDrop = (event: DragEvent, targetRegion: string) => {
  if (!dragState.value.isDragging || dragLocked.value) return
  
  event.preventDefault()
  
  const draggedPanelId = dragState.value.draggedPanel
  if (!draggedPanelId) return
  
  // 找到面板当前所在的区域
  let sourceRegion: string | null = null
  for (const [region, panels] of Object.entries(panelLayout.value)) {
    if (panels.includes(draggedPanelId)) {
      sourceRegion = region
      break
    }
  }
  
  if (sourceRegion && sourceRegion !== targetRegion) {
    // 从源区域移除面板
    const sourceIndex = panelLayout.value[sourceRegion as keyof PanelLayout].indexOf(draggedPanelId)
    if (sourceIndex > -1) {
      panelLayout.value[sourceRegion as keyof PanelLayout].splice(sourceIndex, 1)
    }
    
    // 添加到目标区域的开头（这样更直观）
    panelLayout.value[targetRegion as keyof PanelLayout].unshift(draggedPanelId)
    
    console.log(`面板 ${draggedPanelId} 从 ${sourceRegion} 移动到 ${targetRegion}`)
    console.log('当前布局:', JSON.stringify(panelLayout.value, null, 2))
  }
  
  handleDragEnd()
}

const handleDragEnd = () => {
  dragState.value.isDragging = false
  dragState.value.draggedPanel = null
  dragState.value.dragOverRegion = null
}

// 面板操作方法
const togglePanel = (panelId: string) => {
  panelStates.value[panelId].collapsed = !panelStates.value[panelId].collapsed
}

const togglePin = (panelId: string) => {
  panelStates.value[panelId].pinned = !panelStates.value[panelId].pinned
}

const resetLayout = () => {
  // 重置布局到默认状态
  panelLayout.value = {
    top: ['toolbar'],
    left: ['requests'],
    center: ['content'],
    right: ['tools'],
    bottom: ['status']
  }
  
  // 重置区域大小
  regions.value = {
    top: { size: 80, min: 60, max: 200 },
    left: { size: 25, min: 15, max: 50 },
    center: { size: 73, min: 30, max: 80 },
    right: { size: 2, min: 2, max: 40 },
    bottom: { size: 120, min: 80, max: 300 }
  }
  
  // 重置面板状态
  Object.values(panelStates.value).forEach(panel => {
    panel.collapsed = false
    panel.pinned = panel.id === 'toolbar'
  })
  
  dragLocked.value = false
}

// 事件处理
const onRequestSelect = async (request: RequestItem) => {
  try {
    // 获取完整的请求和响应数据
    const response = await fetch(`http://localhost:8889/api/v1/requests/${request.id}/full`)
    if (response.ok) {
      const fullData = await response.json()
      console.log('获取完整请求数据:', fullData)
      
      // 合并列表数据和完整数据
      const completeRequest: RequestItem = {
        ...request,
        responseHeaders: fullData.response?.headers || {},
        requestBody: fullData.request?.body,
        // 保持使用列表中已解码的响应体，避免base64问题
        responseBody: request.responseBody || fullData.response?.body
      }
      
      selectedRequest.value = completeRequest
      console.log('选中请求（完整数据）:', completeRequest)
    } else {
      console.warn('Failed to get full request data, using list data')
      selectedRequest.value = request
      console.log('选中请求（列表数据）:', request)
    }
  } catch (error) {
    console.error('Error getting full request data:', error)
    selectedRequest.value = request
    console.log('选中请求（fallback）:', request)
  }
}

const onFilterChange = (filters: any) => {
  console.log('Filter changed:', filters)
}

const onClearRequests = () => {
  selectedRequest.value = null
}

// 重放器事件处理
const handleSelectOriginal = (request: RequestItem) => {
  selectedOriginalId.value = request.id
  selectedRepeaterRequest.value = request
  editableRequest.value = formatRequestForEditor(request)
  
  // 修复：正确处理原始请求的响应数据
  console.log('handleSelectOriginal - 原始请求数据:', {
    id: request.id,
    hasResponseBody: !!request.responseBody,
    hasStatusCode: !!request.statusCode,
    responseBodyType: typeof request.responseBody,
    responseBodyLength: request.responseBody ? request.responseBody.length : 0,
    statusCode: request.statusCode
  })
  
  if (request.responseBody || request.statusCode) {
    // 解码响应体（如果是base64编码）
    let decodedResponseBody = request.responseBody
    if (request.responseBody && typeof request.responseBody === 'string') {
      try {
        // 检查是否可能是base64编码
        const isLikelyBase64 = (str: string) => {
          if (str.length % 4 !== 0) return false
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
          if (str.includes('<') || str.includes('{') || str.includes('http')) return false
          return true
        }
        
        if (isLikelyBase64(request.responseBody)) {
          decodedResponseBody = atob(request.responseBody)
          console.log('handleSelectOriginal - 响应体解码:', {
            原始: request.responseBody.substring(0, 20) + '...',
            解码后: decodedResponseBody.substring(0, 50) + '...'
          })
        }
      } catch (error) {
        console.warn('handleSelectOriginal - base64解码失败:', error)
      }
    }
    
    // 构造响应对象供HttpMessageViewer使用
    selectedRepeaterResponse.value = {
      statusCode: request.statusCode,
      responseHeaders: request.responseHeaders,
      responseBody: decodedResponseBody,
      // 为了兼容，同时提供两种格式
      headers: request.responseHeaders,
      body: decodedResponseBody
    }
    
    const response = {
      statusCode: request.statusCode,
      headers: request.responseHeaders,
      body: request.responseBody
    }
    responseContent.value = formatResponseForEditor(response)
  } else {
    selectedRepeaterResponse.value = null
    responseContent.value = '暂无响应数据'
  }
}

const handleSelectHistory = (item: any) => {
  selectedHistoryId.value = item.id
  selectedRepeaterRequest.value = item.request || item
  
  console.log('handleSelectHistory - 重放历史数据:', {
    id: item.id,
    hasResponse: !!item.response,
    responseType: typeof item.response,
    responseStatusCode: item.response?.statusCode,
    responseBodyType: typeof item.response?.body,
    responseBodyLength: item.response?.body ? item.response.body.length : 0
  })
  
  // 设置响应对象
  if (item.response) {
    // 解码响应体（如果是base64编码）
    let decodedResponseBody = item.response.body
    if (item.response.body && typeof item.response.body === 'string') {
      try {
        // 检查是否可能是base64编码
        const isLikelyBase64 = (str: string) => {
          if (str.length % 4 !== 0) return false
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
          if (str.includes('<') || str.includes('{') || str.includes('http')) return false
          return true
        }
        
        if (isLikelyBase64(item.response.body)) {
          decodedResponseBody = atob(item.response.body)
          console.log('handleSelectHistory - 响应体解码:', {
            原始: item.response.body.substring(0, 20) + '...',
            解码后: decodedResponseBody.substring(0, 50) + '...'
          })
        }
      } catch (error) {
        console.warn('handleSelectHistory - base64解码失败:', error)
      }
    }
    
    // 确保重放历史的响应对象格式正确
    selectedRepeaterResponse.value = {
      statusCode: item.response.statusCode,
      responseHeaders: item.response.headers,
      responseBody: decodedResponseBody,
      // 为了兼容，同时提供两种格式
      headers: item.response.headers,
      body: decodedResponseBody
    }
    responseContent.value = formatResponseForEditor(item.response)
    console.log('handleSelectHistory - 设置响应成功:', {
      selectedRepeaterResponseSet: !!selectedRepeaterResponse.value,
      responseContentLength: responseContent.value.length,
      finalResponseStructure: {
        statusCode: selectedRepeaterResponse.value.statusCode,
        hasResponseHeaders: !!selectedRepeaterResponse.value.responseHeaders,
        hasResponseBody: !!selectedRepeaterResponse.value.responseBody,
        responseHeadersCount: selectedRepeaterResponse.value.responseHeaders ? Object.keys(selectedRepeaterResponse.value.responseHeaders).length : 0,
        responseBodyLength: selectedRepeaterResponse.value.responseBody ? selectedRepeaterResponse.value.responseBody.length : 0
      }
    })
  } else {
    selectedRepeaterResponse.value = null
    responseContent.value = '暂无响应数据'
    console.log('handleSelectHistory - 无响应数据')
  }
}

const handleOriginalFilter = (filter: any) => {
  console.log('原始请求过滤:', filter)
}

const handleDeleteOriginalRequests = (requestIds: (string | number)[]) => {
  console.log('删除原始请求:', requestIds)
  
  // 从originalRequests中移除指定的请求
  originalRequests.value = originalRequests.value.filter(
    request => !requestIds.includes(request.id)
  )
  
  // 如果当前选中的请求被删除了，清空选择
  if (selectedOriginalId.value && requestIds.includes(selectedOriginalId.value)) {
    selectedOriginalId.value = null
    selectedRepeaterRequest.value = null
    selectedRepeaterResponse.value = null
    editableRequest.value = ''
    responseContent.value = ''
  }
  
  // 保存到localStorage
  saveRepeaterData()
}

const handleHistoryFilter = (filter: any) => {
  console.log('历史记录过滤:', filter)
}

const handleReplayAgain = async (item: any) => {
  if (!item || !item.id) {
    console.warn('重新重放失败: 无效的记录ID')
    return
  }

  try {
    console.log('重新重放:', item)
    
    // 构造重放请求对象
    const requestToReplay = {
      id: item.id,
      method: item.method || item.request?.method || 'GET',
      path: item.path || item.request?.path || '/',
      host: item.host || item.request?.host || 'localhost',
      headers: item.headers || item.request?.headers || {},
      requestBody: item.requestBody || item.request?.body || '',
      statusCode: item.statusCode || 0,
      duration: item.duration || 0,
      timestamp: item.timestamp || new Date().toISOString(),
      url: `${item.host || 'localhost'}${item.path || '/'}`
    }
    
    // 重放配置
    const config = {
      followRedirects: true,
      timeout: 30000,
      retries: 0
    }
    
    console.log('正在重放请求...', requestToReplay)
    
    // 记录开始时间
    const startTime = Date.now()
    
    // 调用API重放请求
    const result = await ipcApiService.replayRequestWithConfig(requestToReplay, config)
    
    // 计算实际耗时
    const actualDuration = Date.now() - startTime
    
    console.log('重放请求成功:', result)
    
    // 处理响应体（如果是base64编码的话需要解码）
    let processedResponse = result.response
    if (processedResponse && processedResponse.body) {
      try {
        // 如果响应体是base64编码的字符串，解码它
        if (typeof processedResponse.body === 'string' && processedResponse.body.length > 0) {
          // 检查是否可能是base64编码
          const isLikelyBase64 = (str: string) => {
            if (str.length % 4 !== 0) return false
            if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
            if (str.includes('<') || str.includes('{') || str.includes('http')) return false
            return true
          }
          
          if (isLikelyBase64(processedResponse.body)) {
            const decoded = atob(processedResponse.body)
            processedResponse = {
              ...processedResponse,
              body: decoded
            }
            console.log('handleReplayAgain - 响应体解码成功:', {
              原始长度: processedResponse.body.length,
              解码后长度: decoded.length
            })
          } else {
            console.log('handleReplayAgain - 检测为非base64字符串，保持原样')
          }
        }
      } catch (error) {
        console.warn('解码响应体失败，使用原始数据:', error)
      }
    }

    // 添加到重放历史
    const newHistoryItem = {
      id: Date.now().toString(), // 前端临时ID
      backendId: result.id || null, // 后端返回的真实ID
      originalId: item.id,
      method: requestToReplay.method,
      url: `${requestToReplay.host}${requestToReplay.path}`,
      host: requestToReplay.host,
      path: requestToReplay.path,
      statusCode: processedResponse?.statusCode || 0,
      duration: result.responseTime || actualDuration,
      replayTime: new Date(),
      success: result.success || false,
      requestSize: JSON.stringify(requestToReplay).length,
      responseSize: processedResponse?.body ? processedResponse.body.length : 0,
      retryCount: 0,
      errorMessage: result.error || '',
      request: requestToReplay,
      response: processedResponse
    }
    
    // 添加到历史记录的开头
    replayHistory.value.unshift(newHistoryItem)
    
    // 保存到localStorage
    try {
      localStorage.setItem('replayHistory', JSON.stringify(replayHistory.value))
    } catch (error) {
      console.warn('保存重放历史到localStorage失败:', error)
    }
    
    console.log('重放记录已添加到历史')
    
  } catch (error) {
    console.error('重新重放失败:', error)
    
    // 即使重放失败，也要添加到历史记录
    const failedHistoryItem = {
      id: Date.now().toString(), // 前端临时ID（失败的记录通常不会有后端ID）
      backendId: null,
      originalId: item.id,
      method: item.method || item.request?.method || 'GET',
      url: `${item.host || item.request?.host || 'localhost'}${item.path || item.request?.path || '/'}`,
      host: item.host || item.request?.host || 'localhost',
      path: item.path || item.request?.path || '/',
      statusCode: 0,
      duration: 0,
      replayTime: new Date(),
      success: false,
      requestSize: 0,
      responseSize: 0,
      retryCount: 0,
      errorMessage: (error as Error).message || '重放失败',
      request: item.request || item,
      response: null
    }
    
    replayHistory.value.unshift(failedHistoryItem)
    
    // 保存到localStorage
    try {
      localStorage.setItem('replayHistory', JSON.stringify(replayHistory.value))
    } catch (storageError) {
      console.warn('保存重放历史到localStorage失败:', storageError)
    }
    
    alert('重放失败: ' + ((error as Error).message || '未知错误'))
  }
}

const handleCompare = async (item: any) => {
  if (!item || !item.id) {
    console.warn('对比差异失败: 无效的记录ID')
    return
  }

  try {
    console.log('对比差异:', item)
    
    // 获取原始请求的响应数据
    let originalResponse = ''
    let modifiedResponse = ''
    
    // 获取原始响应数据
    if (item.originalId) {
      try {
        // 先尝试从本地原始请求列表中查找
        const localOriginalRequest = originalRequests.value.find(req => req.id == item.originalId)
        if (localOriginalRequest && localOriginalRequest.responseBody) {
          originalResponse = typeof localOriginalRequest.responseBody === 'string' 
            ? localOriginalRequest.responseBody 
            : JSON.stringify(localOriginalRequest.responseBody, null, 2)
        } else {
          // 如果本地没有，且看起来像数据库ID，则尝试从后端获取
          const isBackendId = typeof item.originalId === 'number' || 
                             (typeof item.originalId === 'string' && !item.originalId.match(/^\d{13}$/))
          
          if (isBackendId) {
            try {
              const originalRequest = await ipcApiService.getRequest(String(item.originalId))
              if (originalRequest && originalRequest.responseBody) {
                originalResponse = typeof originalRequest.responseBody === 'string' 
                  ? originalRequest.responseBody 
                  : JSON.stringify(originalRequest.responseBody, null, 2)
              }
            } catch (error) {
              console.warn('从后端获取原始响应失败:', error)
            }
          }
        }
      } catch (error) {
        console.warn('获取原始响应失败:', error)
      }
    }
    
    // 获取重放响应数据
    if (item.response && item.response.body) {
      modifiedResponse = typeof item.response.body === 'string' 
        ? item.response.body 
        : JSON.stringify(item.response.body, null, 2)
    } else if (item.responseBody) {
      modifiedResponse = typeof item.responseBody === 'string' 
        ? item.responseBody 
        : JSON.stringify(item.responseBody, null, 2)
    }
    
    // 如果都没有数据，显示提示
    if (!originalResponse && !modifiedResponse) {
      alert('无法对比差异：缺少响应数据')
      return
    }
    
    // 设置对比数据，确保文本不为空
    diffData.value = {
      originalText: originalResponse || '无原始响应数据',
      modifiedText: modifiedResponse || '无重放响应数据',
      originalLabel: `原始响应 (${item.method || 'GET'} ${item.url || ''})`,
      modifiedLabel: `重放响应 (${formatTime(item.replayTime)})`
    }
    
    console.log('对比数据:', {
      originalLength: diffData.value.originalText.length,
      modifiedLength: diffData.value.modifiedText.length,
      originalText: diffData.value.originalText.substring(0, 100) + '...',
      modifiedText: diffData.value.modifiedText.substring(0, 100) + '...'
    })
    
    // 显示对比弹窗
    showDiffDialog.value = true
    
    console.log('对比差异数据已准备完成')
    
  } catch (error) {
    console.error('对比差异失败:', error)
    alert('对比差异失败: ' + ((error as Error).message || '未知错误'))
  }
}

// 格式化时间的工具函数
const formatTime = (timestamp: Date | string) => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'
  
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  
  // 如果是今天，只显示时间
  if (diff < 24 * 60 * 60 * 1000) {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    const seconds = String(date.getSeconds()).padStart(2, '0')
    return `${hours}:${minutes}:${seconds}`
  }
  
  // 如果是更早，显示日期
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}`
}


const handleDeleteHistory = async (item: any, event?: Event) => {
  if (!item || !item.id) {
    console.warn('删除历史记录失败: 无效的记录ID')
    return
  }

  // 显示定位确认弹窗
  const confirmed = await confirmDialog(
    { message: '确定要删除这条重放记录吗？', placement: 'bottom' },
    event
  )
  if (!confirmed) {
    return
  }

  try {
    console.log('删除历史记录:', item)
    
    // 判断是否为后端记录还是前端临时记录
    const isBackendRecord = item.backendId || (typeof item.id === 'number') || (item.id && !item.id.toString().match(/^\d{13}$/))
    
    if (isBackendRecord) {
      // 后端暂无删除重放记录的API，仅记录日志并删除本地记录
      console.warn('后端重放记录删除暂未支持，仅删除本地记录:', item.backendId || item.id)
    } else {
      console.log('删除前端临时记录，无需调用后端API')
    }
    
    // 从本地状态中移除记录（无论是否为后端记录）
    const index = replayHistory.value.findIndex(record => record.id === item.id)
    if (index > -1) {
      replayHistory.value.splice(index, 1)
      console.log('重放记录已从本地状态移除')
    }
    
    // 保存到localStorage
    try {
      localStorage.setItem('replayHistory', JSON.stringify(replayHistory.value))
    } catch (error) {
      console.warn('保存重放历史到localStorage失败:', error)
    }
    
    console.log('重放记录删除成功')
  } catch (error) {
    console.error('删除历史记录失败:', error)
    alert('删除失败，请重试')
  }
}


const handleReplayRequest = async (request: RequestItem) => {
  try {
    console.log('重放请求:', request)
    // 这里调用API进行重放
    // const result = await api.replayRequest(request.id)
    // 更新重放历史
    // replayHistory.value.unshift(result)
  } catch (error) {
    console.error('重放请求失败:', error)
  }
}

const handleUpdateRequest = (request: RequestItem) => {
  selectedRepeaterRequest.value = request
  console.log('更新请求内容:', request)
}

const handleReplayCompleted = (result: any) => {
  console.log('重放完成，结果:', result)
  
  // 创建重放历史记录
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
  
  // 添加到历史记录的开头
  replayHistory.value.unshift(historyRecord)
  
  // 选择刚添加的历史记录
  selectedHistoryId.value = historyRecord.id
}

// 处理发送到重放器
const handleSendToRepeater = (requests: RequestItem[]) => {
  console.log('发送到重放器:', requests)
  
  // 添加到重放器原始请求列表
  requests.forEach(request => {
    // 检查是否已存在，避免重复
    const exists = originalRequests.value.find(r => r.id === request.id)
    if (!exists) {
      originalRequests.value.push({
        ...request,
        // 为重放器生成新的ID，避免与原始请求冲突
        id: `repeater_${request.id}_${Date.now()}`
      })
    }
  })
  
  // 保存到本地存储
  saveRepeaterData()
  
  // 自动切换到重放器视图
  uiStore.setCurrentView('repeater')
  
  console.log('重放器原始请求列表已更新:', originalRequests.value.length)
}

const formatRequestForEditor = (request: RequestItem) => {
  if (!request) return ''
  
  // 构建请求头部分
  let headers = `${request.method} ${request.path} HTTP/1.1\nHost: ${request.host}\n`
  
  // 添加其他请求头
  if (request.headers && typeof request.headers === 'object') {
    for (const [key, value] of Object.entries(request.headers)) {
      if (key.toLowerCase() !== 'host') { // 避免重复Host头
        headers += `${key}: ${value}\n`
      }
    }
  }
  
  // 添加请求体
  const body = request.requestBody || ''
  return `${headers}\n${body}`
}

const formatResponseForEditor = (response: any) => {
  if (!response) return ''
  
  console.log('formatResponseForEditor - 输入数据:', {
    type: typeof response,
    isArray: Array.isArray(response),
    hasStatusCode: response && typeof response === 'object' && 'statusCode' in response,
    data: response
  })
  
  // 处理数组格式的响应（原始请求数据）
  if (Array.isArray(response)) {
    try {
      return String.fromCharCode.apply(null, response)
    } catch (error) {
      return JSON.stringify(response)
    }
  }
  
  // 处理对象格式的响应（重放返回的响应数据或原始请求的响应数据）
  if (typeof response === 'object' && response.statusCode) {
    let bodyContent = ''
    if (response.body) {
      try {
        // 如果是数组形式的body（原始响应数据）
        if (Array.isArray(response.body)) {
          bodyContent = String.fromCharCode.apply(null, response.body)
        }
        // 如果是base64编码的字符串（Go []byte JSON序列化结果）
        else if (typeof response.body === 'string' && response.body.length > 0) {
          // 检查是否可能是base64编码
          const isLikelyBase64 = (str: string) => {
            // 长度必须是4的倍数（base64特征）
            if (str.length % 4 !== 0) return false
            // 只包含base64字符
            if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
            // 不包含明显的文本特征（如HTML标签、JSON等）
            if (str.includes('<') || str.includes('{') || str.includes('http')) return false
            return true
          }
          
          if (isLikelyBase64(response.body)) {
            try {
              // 尝试base64解码（Go的[]byte会被自动base64编码）
              const decoded = atob(response.body)
              bodyContent = decoded
              console.log('formatResponseForEditor - base64解码成功:', {
                原始长度: response.body.length,
                解码后长度: decoded.length,
                解码后预览: decoded.substring(0, 100) + '...'
              })
            } catch (decodeError) {
              // 如果解码失败，直接使用原始字符串
              console.warn('formatResponseForEditor - base64解码失败，使用原始字符串:', decodeError)
              bodyContent = response.body
            }
          } else {
            // 不像base64编码，直接使用原始字符串
            console.log('formatResponseForEditor - 检测为非base64字符串，直接使用')
            bodyContent = response.body
          }
        } else {
          bodyContent = response.body || ''
        }
      } catch (error) {
        console.warn('formatResponseForEditor - 处理响应体失败:', error)
        bodyContent = response.body || ''
      }
    }
    
    // 构建响应头部分
    let headers = ''
    if (response.headers && typeof response.headers === 'object') {
      for (const [key, value] of Object.entries(response.headers)) {
        headers += `${key}: ${value}\n`
      }
    }
    
    const result = `HTTP/1.1 ${response.statusCode}\n${headers}\n${bodyContent}`
    
    console.log('formatResponseForEditor - 最终结果:', {
      statusCode: response.statusCode,
      headersCount: Object.keys(response.headers || {}).length,
      bodyLength: bodyContent.length,
      resultLength: result.length,
      resultPreview: result.substring(0, 200) + '...'
    })
    
    return result
  }
  
  // 处理字符串响应
  if (typeof response === 'string') {
    return response
  }
  
  return String(response)
}

// 生命周期
onMounted(async () => {
  updateContainerHeight()
  window.addEventListener('resize', updateContainerHeight)
  
  // 恢复重放器数据
  loadRepeaterData()
  
  // 从后端同步重放历史数据
  await syncReplayHistoryFromBackend()
  
  // 监听重放器数据变化，自动保存
  watch([originalRequests, replayHistory], () => {
    saveRepeaterData()
  }, { deep: true })
  
  // 初始化IPC连接和数据加载
  console.log('主布局初始化IPC连接')
  try {
    await requestsStore.initializeIPC()
    console.log('IPC连接初始化完成')
    
    // 重放器数据独立管理 - 显示已加载的数据状态
    console.log('🔄 重放器数据状态:', {
      originalRequestsCount: originalRequests.value.length,
      replayHistoryCount: replayHistory.value.length
    })
  } catch (error) {
    console.error('IPC连接初始化失败:', error)
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', updateContainerHeight)
  
  // 断开IPC连接
  console.log('主布局断开IPC连接')
  requestsStore.disconnectIPC()
})
</script>

<style scoped>
/* 保留关键的拖拽效果和定制样式 */
.drag-over::before {
  content: '在此放置面板';
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: #3b82f6;
  color: white;
  padding: 0.5rem 1rem;
  border-radius: 4px;
  font-size: 0.875rem;
  font-weight: 600;
  z-index: 1000;
  pointer-events: none;
}

/* 右侧折叠面板文本 */
.collapsed::before {
  content: '工具';
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(90deg);
  font-size: 0.75rem;
  color: #6b7280;
  white-space: nowrap;
  pointer-events: none;
}

/* 重放器管理区域样式 - 保持功能必需的CSS */
.repeater-request-manager {
  @apply h-full flex flex-col overflow-hidden;
}

.request-manager-content {
  @apply h-full flex flex-col overflow-hidden;
}

.manager-section {
  @apply flex flex-col overflow-hidden;
}

.original-section {
  @apply flex-1 min-h-[250px];
}

.history-section {
  @apply flex-1 min-h-[250px];
}

.manager-splitter {
  @apply h-1 bg-gray-200 cursor-row-resize flex-shrink-0 hover:bg-gray-300;
}

.section-title {
  @apply px-4 py-3 bg-gray-50 border-b border-gray-200 font-semibold text-sm text-gray-700;
}
</style>