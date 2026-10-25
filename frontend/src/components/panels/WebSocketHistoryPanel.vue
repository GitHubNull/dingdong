<template>
  <div class="websocket-history-panel">
    <!-- 视图模式切换工具栏 -->
    <div class="history-header">
      <div class="header-left">
        <h3 class="panel-title">
          <RiArrowLeftRightLine size="16" class="mr-2" />
          WebSocket 历史记录
        </h3>
        <span class="request-count">({{ filteredMessages.length }} 条消息)</span>
      </div>
      
      <div class="header-right">
        <ViewModeToggle 
          v-model="viewMode"
          @mode-change="handleViewModeChange"
        />
      </div>
    </div>

    <!-- 内容区域 - 根据视图模式动态切换布局 -->
    <div class="history-content" :class="`layout-${viewMode}`">
      <!-- 左右布局模式 -->
      <template v-if="viewMode === 'left-right'">
        <div class="message-list-container">
          <WebSocketMessageList 
            :messages="filteredMessages"
            :selected-message="selectedMessage"
            @message-select="handleMessageSelect"
            @send-to-repeater="handleSendToRepeater"
            class="message-list-embedded"
          />
        </div>
        
        <ResizableSplitter 
          direction="horizontal"
          @resize="handleHorizontalResize"
        />
        
        <div class="message-detail-container" :style="{ width: rightPanelWidth }">
          <WebSocketMessageDetail 
            :selected-message="selectedMessage"
            class="message-detail-embedded"
          />
        </div>
      </template>

      <!-- 上下布局模式 -->
      <template v-else-if="viewMode === 'top-bottom'">
        <div class="message-list-container top">
          <WebSocketMessageList 
            :messages="filteredMessages"
            :selected-message="selectedMessage"
            @message-select="handleMessageSelect"
            @send-to-repeater="handleSendToRepeater"
            class="message-list-embedded"
          />
        </div>
        
        <ResizableSplitter 
          direction="vertical"
          @resize="handleVerticalResize"
        />
        
        <div class="message-detail-container bottom" :style="{ height: bottomPanelHeight }">
          <WebSocketMessageDetail 
            :selected-message="selectedMessage"
            class="message-detail-embedded"
          />
        </div>
      </template>

      <!-- 标签页模式 -->
      <template v-else-if="viewMode === 'tabs'">
        <GTabs
          v-model="activeTabsSubTab"
          :tabs="historyTabs"
          @tab-change="handleTabChange"
          class="history-tabs"
        >
          <!-- 消息列表标签 -->
          <div v-show="activeTabsSubTab === 'list'" class="tab-content">
            <WebSocketMessageList 
              :messages="filteredMessages"
              :selected-message="selectedMessage"
              @message-select="handleMessageSelect"
              @send-to-repeater="handleSendToRepeater"
              class="message-list-embedded"
            />
          </div>
          
          <!-- 消息详情标签 -->
          <div v-show="activeTabsSubTab === 'detail'" class="tab-content">
            <WebSocketMessageDetail 
              :selected-message="selectedMessage"
              class="message-detail-embedded"
            />
          </div>
        </GTabs>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import WebSocketMessageList from '@/components/common/WebSocketMessageList.vue'
import WebSocketMessageDetail from '@/components/common/WebSocketMessageDetail.vue'
import { RiArrowLeftRightLine, RiListUnordered, RiInformationLine } from '@remixicon/vue'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

// WebSocket消息接口
interface WebSocketMessage {
  id: string
  connectionId: string
  direction: 'incoming' | 'outgoing'
  type: 'text' | 'binary'
  data: string | ArrayBuffer
  timestamp: Date
  size: number
  url?: string
}

interface Props {
  selectedMessage?: WebSocketMessage | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'message-select': [message: WebSocketMessage]
  'send-to-repeater': [messages: WebSocketMessage[]]
}>()

// 视图模式状态
const viewMode = ref<ViewMode>('left-right')
const activeTabsSubTab = ref('list')

// 面板尺寸控制
const rightPanelWidth = ref('45%')
const bottomPanelHeight = ref('45%')

// 内部选中的消息
const selectedMessage = ref<WebSocketMessage | null>(props.selectedMessage || null)

// 模拟WebSocket消息数据
const messages = ref<WebSocketMessage[]>([
  {
    id: '1',
    connectionId: 'ws-001',
    direction: 'outgoing',
    type: 'text',
    data: '{"type":"ping","timestamp":' + Date.now() + '}',
    timestamp: new Date(Date.now() - 5000),
    size: 45,
    url: 'wss://api.example.com/ws'
  },
  {
    id: '2',
    connectionId: 'ws-001',
    direction: 'incoming',
    type: 'text',
    data: '{"type":"pong","timestamp":' + Date.now() + '}',
    timestamp: new Date(Date.now() - 4000),
    size: 45,
    url: 'wss://api.example.com/ws'
  },
  {
    id: '3',
    connectionId: 'ws-002',
    direction: 'outgoing',
    type: 'text',
    data: '{"type":"subscribe","channel":"user-123"}',
    timestamp: new Date(Date.now() - 3000),
    size: 42,
    url: 'wss://chat.example.com/ws'
  }
])

// 标签页配置（仅在标签页模式下使用）
// 注意：GTabs 正在改造为接收 Ri 组件对象，此处以 string 断言过渡
const historyTabs = computed(() => [
  { name: 'list', label: '消息列表', icon: RiListUnordered },
  { name: 'detail', label: '消息详情', icon: RiInformationLine }
])

// 获取过滤后的消息列表
const filteredMessages = computed(() => {
  return messages.value
})

// 视图模式切换处理
const handleViewModeChange = (mode: ViewMode) => {
  console.log('WebSocket历史面板 - 视图模式切换:', mode)
  viewMode.value = mode
  
  // 在标签页模式下，如果有选中的消息，自动切换到详情标签
  if (mode === 'tabs' && selectedMessage.value) {
    activeTabsSubTab.value = 'detail'
  }
}

// 可拖拽分割条处理
const handleHorizontalResize = (delta: number) => {
  const container = document.querySelector('.history-content')
  if (!container) return
  
  const containerWidth = container.clientWidth
  const currentWidth = parseFloat(rightPanelWidth.value)
  const deltaPercent = (delta / containerWidth) * 100
  
  let newWidth = currentWidth - deltaPercent
  newWidth = Math.max(20, Math.min(80, newWidth)) // 限制在20%-80%之间
  
  rightPanelWidth.value = `${newWidth}%`
}

const handleVerticalResize = (delta: number) => {
  const container = document.querySelector('.history-content')
  if (!container) return
  
  const containerHeight = container.clientHeight
  const currentHeight = parseFloat(bottomPanelHeight.value)
  const deltaPercent = (delta / containerHeight) * 100
  
  let newHeight = currentHeight - deltaPercent
  newHeight = Math.max(20, Math.min(80, newHeight)) // 限制在20%-80%之间
  
  bottomPanelHeight.value = `${newHeight}%`
}

// 消息选择处理
const handleMessageSelect = (message: WebSocketMessage) => {
  selectedMessage.value = message
  emit('message-select', message)
  
  // 在标签页模式下，选中消息后自动切换到详情标签
  if (viewMode.value === 'tabs') {
    activeTabsSubTab.value = 'detail'
  }
}

// 发送到重放器处理
const handleSendToRepeater = (messages: WebSocketMessage[]) => {
  emit('send-to-repeater', messages)
}

// 标签页切换处理
const handleTabChange = (tabName: string) => {
  console.log('WebSocket历史面板 - 标签页切换:', tabName)
  activeTabsSubTab.value = tabName
}

// 监听外部传入的选中消息
watch(() => props.selectedMessage, (newMessage) => {
  if (newMessage) {
    selectedMessage.value = newMessage
    
    // 在标签页模式下，如果有新的选中消息，切换到详情标签
    if (viewMode.value === 'tabs') {
      activeTabsSubTab.value = 'detail'
    }
  }
}, { immediate: true })

// 初始化
onMounted(() => {
  console.log('WebSocket历史面板初始化')
})
</script>

<style scoped>
.websocket-history-panel {
  @apply h-full w-full flex flex-col bg-white;
}

.history-header {
  @apply flex items-center justify-between p-4 bg-gray-50 border-b border-gray-200 flex-shrink-0;
}

.header-left {
  @apply flex items-center gap-2;
}

.panel-title {
  @apply text-lg font-semibold text-gray-800 flex items-center;
}

.request-count {
  @apply text-sm text-gray-500;
}

.header-right {
  @apply flex items-center gap-2;
}

.history-content {
  @apply flex-1 overflow-hidden;
}

/* 左右布局 */
.layout-left-right {
  @apply flex h-full;
}

.layout-left-right .message-list-container {
  @apply flex-1 min-w-0;
}

.layout-left-right .message-detail-container {
  @apply flex-shrink-0 min-w-0;
}

/* 上下布局 */
.layout-top-bottom {
  @apply flex flex-col h-full;
}

.layout-top-bottom .message-list-container.top {
  @apply flex-1 min-h-0;
}

.layout-top-bottom .message-detail-container.bottom {
  @apply flex-shrink-0 min-h-0;
}

/* 标签页布局 */
.layout-tabs {
  @apply h-full;
}

.history-tabs {
  @apply h-full;
}

.tab-content {
  @apply h-full;
}

/* 嵌入式组件样式调整 */
.message-list-embedded,
.message-detail-embedded {
  @apply h-full border-0;
}

/* 确保内容区域正确占满空间 */
.message-list-container,
.message-detail-container {
  @apply h-full overflow-hidden;
}
</style>

