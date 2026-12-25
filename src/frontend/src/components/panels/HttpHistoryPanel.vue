<template>
  <div class="http-history-panel">
    <!-- 内容区域 - 根据视图模式动态切换布局 -->
    <div class="history-content" :class="`layout-${viewMode}`">
      <!-- 左右布局模式 -->
      <AppSplitter
        v-if="viewMode === 'left-right'"
        v-model:split="leftWidth"
        class="history-split"
        layout="horizontal"
        :default-split="55"
        :min-percent="20"
        :max-percent="80"
      >
        <template #first>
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
        </template>

        <template #second>
          <div class="request-detail-container">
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
      </AppSplitter>

      <!-- 上下布局模式 -->
      <AppSplitter
        v-else-if="viewMode === 'top-bottom'"
        v-model:split="topHeight"
        class="history-split"
        layout="vertical"
        :default-split="55"
        :min-percent="20"
        :max-percent="80"
      >
        <template #first>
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
        </template>

        <template #second>
          <div class="request-detail-container bottom">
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
      </AppSplitter>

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
import AppSplitter from '@/components/layout/AppSplitter.vue'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { httpHistoryViewStore } from '@/stores/httpHistoryView'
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

// 面板尺寸控制（列表侧占 leftWidth/topHeight，详情侧取剩余比例；不持久化）
const leftWidth = ref(55)
const topHeight = ref(55)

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
  httpHistoryViewStore.selectedRequest.value = request
}

// 标签页切换处理
const handleTabChange = (tabName: string) => {
  console.log('HTTP历史面板 - 标签页切换:', tabName)
  activeTabsSubTab.value = tabName
}

// 监听外部传入的选中请求（store 清除选择时同步清空本地详情）
watch(() => props.selectedRequest, (newRequest) => {
  selectedRequest.value = newRequest ?? null
  if (newRequest && viewMode.value === 'tabs') {
    activeTabsSubTab.value = 'detail'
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

/* 左右 / 上下布局容器（比例与拖拽由 AppSplitter 管理） */
.history-split {
  @apply h-full w-full;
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