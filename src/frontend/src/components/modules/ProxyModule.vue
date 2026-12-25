<template>
  <div class="proxy-module">
    <!-- 代理模块标签页 -->
    <GTabs
      v-model="activeTab"
      :tabs="proxyTabs"
      compact
      @tab-change="handleTabChange"
    >
      <!-- 页签栏右侧布局切换组：页面布局（HTTP/WS 历史）+ 报文布局（HTTP 历史） -->
      <template #actions>
        <!-- 代理自动化配置快速入口（布局切换组左侧，所有页签可见） -->
        <button
          type="button"
          class="proxy-auto-entry"
          :title="t('proxyAuto.title')"
          :aria-label="t('proxyAuto.title')"
          @click="openProxyAuto"
        >
          <DdWand size="16" />
        </button>
        <ViewModeToggle
          v-if="activeTab === 'http-history'"
          v-model="pageLayout"
          :group-label="t('proxy.layoutGroups.page.label')"
          :group-description="t('proxy.layoutGroups.page.description')"
        />
        <ViewModeToggle
          v-if="activeTab === 'http-history'"
          v-model="messageLayout"
          variant="accent"
          :group-label="t('proxy.layoutGroups.message.label')"
          :group-description="t('proxy.layoutGroups.message.description')"
        />
      </template>

      <!-- 视图栈：非激活页签保持挂载（跨模块切换保留选中与视图状态） -->
      <GViewStack :model-value="activeTab" class="proxy-view-stack">
        <GViewStackItem name="intercept" class="tab-content">
          <InterceptPanel />
        </GViewStackItem>
        <GViewStackItem name="http-history" class="tab-content">
          <HttpHistoryPanel
            :selected-request="selectedRequest"
            @request-select="onRequestSelect"
            @send-to-repeater="handleSendToRepeater"
          />
        </GViewStackItem>
        <GViewStackItem name="websocket-history" class="tab-content">
          <WebSocketHistoryPanel />
        </GViewStackItem>
      </GViewStack>
    </GTabs>

    <!-- 代理自动化配置弹窗（GModal teleport 到 body，页签内挂载即可） -->
    <ProxyAutoModal
      :visible="showProxyAutoModal"
      :config="proxyAutoConfig"
      :save-error="proxyAutoSaveError"
      @close="showProxyAutoModal = false"
      @save="handleProxyAutoSave"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdWand } from '@/components/ui/icon/ddCompatIcons'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import GViewStack from 'dingdong-ui/components/layout/GViewStack.vue'
import GViewStackItem from 'dingdong-ui/components/layout/GViewStackItem.vue'
import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import type { DdIconName } from '@/components/ui/icon'
import InterceptPanel from '@/components/panels/InterceptPanel.vue'
import HttpHistoryPanel from '@/components/panels/HttpHistoryPanel.vue'
import WebSocketHistoryPanel from '@/components/panels/WebSocketHistoryPanel.vue'
import ProxyAutoModal from '@/components/proxyAuto/ProxyAutoModal.vue'
import { useProxyAutoModal } from '@/components/proxyAuto/useProxyAutoModal'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { httpHistoryViewStore } from '@/stores/httpHistoryView'
import { wsStore } from '@/stores/websocket'
import { viewLayoutStore, type ViewMode } from '@/stores/viewLayout'
import { navigationStore, type ProxyTab } from '@/stores/navigation'
import { apiService } from '@/services/api'

const { t } = useI18n()

// 代理自动化配置弹窗（页签栏快速入口）
const {
  showModal: showProxyAutoModal,
  config: proxyAutoConfig,
  saveError: proxyAutoSaveError,
  open: openProxyAuto,
  save: handleProxyAutoSave
} = useProxyAutoModal()

// 活动标签页（提升到导航 store，供首次引导准确定位）
const activeTab = computed<string>({
  get: () => navigationStore.activeProxyTab.value,
  set: (value) => navigationStore.openProxyTab(value as ProxyTab)
})

// 页签栏布局切换组（页面布局仅 HTTP 历史；WS 历史为固定会话/帧/详情三区布局）
const pageLayout = computed<ViewMode>({
  get: () => viewLayoutStore.historyViewMode.value,
  set: (value) => { viewLayoutStore.historyViewMode.value = value }
})

const messageLayout = computed<ViewMode>({
  get: () => viewLayoutStore.messageViewMode.value,
  set: (value) => { viewLayoutStore.messageViewMode.value = value }
})

// 选中的请求（跨模块切换保留：行高亮、勾选与详情对象由会话内 store 持有）
httpHistoryViewStore.pruneSelection(requestsStore.requests.value)
const selectedRequest = httpHistoryViewStore.selectedRequest

// 标签页配置（GTabs 用 <component :is> 渲染，dd-* 品牌图标经包装组件传入）
const ddTabIcon = (name: DdIconName) => ddIconComponent(name)

const proxyTabs = computed(() => [
  { name: 'intercept', label: t('proxy.tabs.intercept'), icon: ddTabIcon('dd-intercept') },
  { name: 'http-history', label: t('proxy.tabs.httpHistory'), icon: ddTabIcon('dd-history') },
  { name: 'websocket-history', label: t('proxy.tabs.websocketHistory'), icon: ddTabIcon('dd-websocket') }
])

// 标签页切换处理
const handleTabChange = (tabName: string) => {
  console.log('代理模块 - 切换标签页:', tabName)
  navigationStore.openProxyTab(tabName as ProxyTab)
}

// 事件处理：快速连选时只采纳最后一次选择的详情，避免过期响应把内容回跳
let selectToken = 0
const onRequestSelect = async (request: RequestItem) => {
  const token = ++selectToken
  try {
    // 详情走唯一链路：apiService → tauriAdapter → tauriApi（单次转换，含响应头/响应体/状态码）
    const fullData = await apiService.getRequestDetail(request.id)
    if (token !== selectToken) return
    // 详情字段覆盖列表行，保证响应面板拿到完整数据
    selectedRequest.value = fullData ? { ...request, ...fullData } : request
  } catch (error) {
    if (token !== selectToken) return
    console.error('获取完整请求数据失败:', error)
    selectedRequest.value = request
  }
}

const handleSendToRepeater = (requests: RequestItem[]) => {
  console.log('代理模块 - 发送到重放器:', requests)
  emitSendToRepeater(requests)
}

// 定义emits
const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
}>()

const emitSendToRepeater = (requests: RequestItem[]) => {
  emit('send-to-repeater', requests)
}

// 生命周期
onMounted(async () => {
  console.log('代理模块初始化')
  
  // 初始化IPC连接
  try {
    await requestsStore.initializeIPC()
    wsStore.init()
    httpHistoryViewStore.pruneSelection(requestsStore.requests.value)
    console.log('代理模块 - IPC连接初始化完成')
  } catch (error) {
    console.error('代理模块 - IPC连接初始化失败:', error)
  }
})

onUnmounted(() => {
  console.log('代理模块销毁')
  // 这里不需要断开IPC，因为其他模块可能还在使用
})
</script>

<style scoped>
.proxy-module {
  @apply h-full w-full bg-gray-50;
}

.proxy-view-stack {
  @apply h-full w-full;
  grid-template-rows: minmax(0, 1fr);
  align-content: stretch;
}

.tab-content {
  @apply h-full w-full min-h-0;
}

.proxy-auto-entry {
  @apply inline-flex items-center justify-center self-center w-7 h-7 rounded border border-gray-300
         bg-white text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-300
         transition-colors flex-none;
}
</style>