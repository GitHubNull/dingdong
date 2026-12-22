<template>
  <div class="http-history-panel">
    <!-- 内容区域 - 根据视图模式动态切换布局 -->
    <div class="history-content" :class="`layout-${viewMode}`">
      <!-- 左右布局模式 -->
      <template v-if="viewMode === 'left-right'">
        <div class="request-list-container" data-tour="http-history-list">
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
            :allow-manual-pipeline="true"
            hide-toolbar
            class="content-panel-embedded"
            @send-to-repeater="handleSendToRepeater"
            @update-request="handleRequestUpdate"
          />
        </div>
      </template>

      <!-- 上下布局模式 -->
      <template v-else-if="viewMode === 'top-bottom'">
        <div class="request-list-container top" data-tour="http-history-list">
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
            :allow-manual-pipeline="true"
            hide-toolbar
            class="content-panel-embedded"
            @send-to-repeater="handleSendToRepeater"
            @update-request="handleRequestUpdate"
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
              :allow-manual-pipeline="true"
              hide-toolbar
              class="content-panel-embedded"
              @send-to-repeater="handleSendToRepeater"
              @update-request="handleRequestUpdate"
            />
          </div>
        </GTabs>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import EnhancedRequestListPanel from '@/components/panels/EnhancedRequestListPanel.vue'
import ContentPanel from '@/components/panels/ContentPanel.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { viewLayoutStore } from '@/stores/viewLayout'
import { DdInfo, DdList } from '@/components/ui/icon/ddCompatIcons'
interface Props {
  selectedRequest?: RequestItem | null
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<{
  'request-select': [request: RequestItem]
  'send-to-repeater': [requests: RequestItem[]]
}>()

// 视图模式状态（切换组在代理页签栏右侧，状态经共享 store）
const viewMode = viewLayoutStore.historyViewMode
const activeTabsSubTab = ref('list')

// 面板尺寸控制
const rightPanelWidth = ref('45%')
const bottomPanelHeight = ref('45%')

// 内部选中的请求
const selectedRequest = ref<RequestItem | null>(props.selectedRequest || null)

// 标签页配置（仅在标签页模式下使用）
// 注意：GTabs 正在改造为接收 Ri 组件对象，此处以 string 断言过渡
const historyTabs = computed(() => [
  { name: 'list', label: t('request.tabs.list'), icon: DdList },
  { name: 'detail', label: t('request.tabs.detail'), icon: DdInfo }
])

// 获取过滤后的请求列表
const filteredRequests = computed(() => {
  return requestsStore.requests.value || []
})

// 切换到标签页模式时，已有选中请求则自动跳到详情子标签
watch(viewMode, (mode) => {
  if (mode === 'tabs' && selectedRequest.value) {
    activeTabsSubTab.value = 'detail'
  }
})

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

// 请求选择处理：先通知父级拉取完整详情，拿到后经 props.selectedRequest 统一写入，
// 避免先把行数据（无响应体）整篇渲染一次、详情返回后又整篇替换（二次重绘 + 默认美化模式判定失真）
const handleRequestSelect = (request: RequestItem) => {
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

const handleRequestUpdate = (request: RequestItem) => {
  selectedRequest.value = request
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