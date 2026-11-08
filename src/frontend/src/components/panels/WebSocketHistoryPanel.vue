<template>
  <div class="websocket-history-panel">
    <!-- 视图模式切换工具栏 -->
    <div class="history-header">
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
          <WebSocketFrameTable
            @select="handleMessageSelect"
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
          <WebSocketFrameTable
            @select="handleMessageSelect"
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
            <WebSocketFrameTable
              @select="handleMessageSelect"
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
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import WebSocketFrameTable from '@/components/websocket/WebSocketFrameTable.vue'
import WebSocketMessageDetail from '@/components/common/WebSocketMessageDetail.vue'
import { RiListUnordered, RiInformationLine } from '@remixicon/vue'
import { wsStore } from '@/stores/websocket'
import type { WebSocketMessage } from '@/services/api'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

// 视图模式状态
const viewMode = ref<ViewMode>('top-bottom')
const activeTabsSubTab = ref('list')

// 面板尺寸控制
const rightPanelWidth = ref('45%')
const bottomPanelHeight = ref('45%')

const selectedMessage = wsStore.selectedMessage

const { t } = useI18n()

// 标签页配置（仅在标签页模式下使用）
const historyTabs = computed(() => [
  { name: 'list', label: t('request.websocket.listTab'), icon: RiListUnordered },
  { name: 'detail', label: t('request.websocket.detailTab'), icon: RiInformationLine }
])

// 视图模式切换处理
const handleViewModeChange = (mode: ViewMode) => {
  viewMode.value = mode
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
  newWidth = Math.max(20, Math.min(80, newWidth))

  rightPanelWidth.value = `${newWidth}%`
}

const handleVerticalResize = (delta: number) => {
  const container = document.querySelector('.history-content')
  if (!container) return

  const containerHeight = container.clientHeight
  const currentHeight = parseFloat(bottomPanelHeight.value)
  const deltaPercent = (delta / containerHeight) * 100

  let newHeight = currentHeight - deltaPercent
  newHeight = Math.max(20, Math.min(80, newHeight))

  bottomPanelHeight.value = `${newHeight}%`
}

// 消息选择处理
const handleMessageSelect = (message: WebSocketMessage) => {
  void wsStore.selectMessage(message)
  if (viewMode.value === 'tabs') {
    activeTabsSubTab.value = 'detail'
  }
}

// 标签页切换处理
const handleTabChange = (tabName: string) => {
  activeTabsSubTab.value = tabName
}

// 初始化
onMounted(() => {
  wsStore.init()
})
</script>

<style scoped>
.websocket-history-panel {
  @apply h-full w-full flex flex-col bg-white;
}

.history-header {
  @apply flex items-center justify-end px-3 py-1.5 bg-gray-50 border-b border-gray-200 flex-shrink-0;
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
