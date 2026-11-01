<template>
  <div class="http-history-panel">
    <!-- 视图模式切换工具栏 -->
    <div class="history-header">
      <div class="header-left">
        <h3 class="panel-title">
          <RiHistoryLine size="14" class="mr-1.5" />
          HTTP 历史记录
        </h3>
        <span class="request-count">({{ filteredRequests.length }} 条记录)</span>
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
        <div class="request-list-container">
          <EnhancedRequestListPanel 
            :requests="filteredRequests"
            :selected-request="selectedRequest"
            :show-header="false"
            @request-select="handleRequestSelect"
            @send-to-repeater="handleSendToRepeater"
            class="request-list-embedded"
          />
        </div>
        
        <ResizableSplitter 
          direction="horizontal"
          @resize="handleHorizontalResize"
        />
        
        <div class="request-detail-container" :style="{ width: rightPanelWidth }">
          <ContentPanel
            :selected-request="selectedRequest"
            :show-header="false"
            class="content-panel-embedded"
            @send-to-repeater="handleSendToRepeater"
          />
        </div>
      </template>

      <!-- 上下布局模式 -->
      <template v-else-if="viewMode === 'top-bottom'">
        <div class="request-list-container top">
          <EnhancedRequestListPanel 
            :requests="filteredRequests"
            :selected-request="selectedRequest"
            :show-header="false"
            @request-select="handleRequestSelect"
            @send-to-repeater="handleSendToRepeater"
            class="request-list-embedded"
          />
        </div>
        
        <ResizableSplitter 
          direction="vertical"
          @resize="handleVerticalResize"
        />
        
        <div class="request-detail-container bottom" :style="{ height: bottomPanelHeight }">
          <ContentPanel
            :selected-request="selectedRequest"
            :show-header="false"
            class="content-panel-embedded"
            @send-to-repeater="handleSendToRepeater"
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
          <!-- 请求列表标签 -->
          <div v-show="activeTabsSubTab === 'list'" class="tab-content">
            <EnhancedRequestListPanel 
              :requests="filteredRequests"
              :selected-request="selectedRequest"
              :show-header="false"
              @request-select="handleRequestSelect"
              @send-to-repeater="handleSendToRepeater"
              class="request-list-embedded"
            />
          </div>
          
          <!-- 请求详情标签 -->
          <div v-show="activeTabsSubTab === 'detail'" class="tab-content">
            <ContentPanel
              :selected-request="selectedRequest"
              :show-header="false"
              class="content-panel-embedded"
              @send-to-repeater="handleSendToRepeater"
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
import EnhancedRequestListPanel from '@/components/panels/EnhancedRequestListPanel.vue'
import ContentPanel from '@/components/panels/ContentPanel.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { RiHistoryLine, RiListUnordered, RiInformationLine } from '@remixicon/vue'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

interface Props {
  selectedRequest?: RequestItem | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'request-select': [request: RequestItem]
  'send-to-repeater': [requests: RequestItem[]]
}>()

// 视图模式状态
const viewMode = ref<ViewMode>('left-right')
const activeTabsSubTab = ref('list')

// 面板尺寸控制
const rightPanelWidth = ref('45%')
const bottomPanelHeight = ref('45%')

// 内部选中的请求
const selectedRequest = ref<RequestItem | null>(props.selectedRequest || null)

// 标签页配置（仅在标签页模式下使用）
// 注意：GTabs 正在改造为接收 Ri 组件对象，此处以 string 断言过渡
const historyTabs = computed(() => [
  { name: 'list', label: '请求列表', icon: RiListUnordered },
  { name: 'detail', label: '请求详情', icon: RiInformationLine }
])

// 获取过滤后的请求列表
const filteredRequests = computed(() => {
  return requestsStore.requests.value || []
})

// 视图模式切换处理
const handleViewModeChange = (mode: ViewMode) => {
  console.log('HTTP历史面板 - 视图模式切换:', mode)
  viewMode.value = mode
  
  // 在标签页模式下，如果有选中的请求，自动切换到详情标签
  if (mode === 'tabs' && selectedRequest.value) {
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

// 请求选择处理
const handleRequestSelect = (request: RequestItem) => {
  selectedRequest.value = request
  emit('request-select', request)
  
  // 在标签页模式下，选中请求后自动切换到详情标签
  if (viewMode.value === 'tabs') {
    activeTabsSubTab.value = 'detail'
  }
}

// 发送到重放器处理
const handleSendToRepeater = (requests: RequestItem[]) => {
  emit('send-to-repeater', requests)
}

// 标签页切换处理
const handleTabChange = (tabName: string) => {
  console.log('HTTP历史面板 - 标签页切换:', tabName)
  activeTabsSubTab.value = tabName
}

// 监听外部传入的选中请求
watch(() => props.selectedRequest, (newRequest) => {
  if (newRequest) {
    selectedRequest.value = newRequest
    
    // 在标签页模式下，如果有新的选中请求，切换到详情标签
    if (viewMode.value === 'tabs') {
      activeTabsSubTab.value = 'detail'
    }
  }
}, { immediate: true })

// 初始化
onMounted(() => {
  console.log('HTTP历史面板初始化')
})
</script>

<style scoped>
.http-history-panel {
  @apply h-full w-full flex flex-col bg-white;
}

.history-header {
  @apply flex items-center justify-between px-3 py-1.5 bg-gray-50 border-b border-gray-200 flex-shrink-0;
}

.header-left {
  @apply flex items-center gap-2;
}

.panel-title {
  @apply text-sm font-semibold text-gray-800 flex items-center;
}

.request-count {
  @apply text-xs text-gray-500;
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

.layout-left-right .request-list-container {
  @apply flex-1 min-w-0;
}

.layout-left-right .request-detail-container {
  @apply flex-shrink-0 min-w-0;
}

/* 上下布局 */
.layout-top-bottom {
  @apply flex flex-col h-full;
}

.layout-top-bottom .request-list-container.top {
  @apply flex-1 min-h-0;
}

.layout-top-bottom .request-detail-container.bottom {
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
.request-list-embedded,
.content-panel-embedded {
  @apply h-full border-0;
}

/* 确保内容区域正确占满空间 */
.request-list-container,
.request-detail-container {
  @apply h-full overflow-hidden;
}
</style>