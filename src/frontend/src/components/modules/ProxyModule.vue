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
          v-if="activeTab !== 'intercept'"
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

      <!-- 拦截标签页 -->
      <div v-show="activeTab === 'intercept'" class="tab-content">
        <InterceptPanel />
      </div>

      <!-- HTTP历史标签页 -->
      <div v-show="activeTab === 'http-history'" class="tab-content">
        <HttpHistoryPanel 
          :selected-request="selectedRequest"
          @request-select="onRequestSelect"
          @send-to-repeater="handleSendToRepeater"
        />
      </div>

      <!-- WebSocket历史标签页 -->
      <div v-show="activeTab === 'websocket-history'" class="tab-content">
        <WebSocketHistoryPanel />
      </div>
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
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdWand } from '@/components/ui/icon/ddCompatIcons'
import GTabs from '@/components/ui/navigation/GTabs.vue'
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

// 页签栏布局切换组（HTTP/WS 历史共用「页面布局」组，按当前页签写入各自状态）
const pageLayout = computed<ViewMode>({
  get: () => activeTab.value === 'websocket-history'
    ? viewLayoutStore.websocketViewMode.value
    : viewLayoutStore.historyViewMode.value,
  set: (value) => {
    if (activeTab.value === 'websocket-history') viewLayoutStore.websocketViewMode.value = value
    else viewLayoutStore.historyViewMode.value = value
  }
})

const messageLayout = computed<ViewMode>({
  get: () => viewLayoutStore.messageViewMode.value,
  set: (value) => { viewLayoutStore.messageViewMode.value = value }
})

// 选中的请求
const selectedRequest = ref<RequestItem | null>(null)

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

// 事件处理
const onRequestSelect = async (request: RequestItem) => {
  try {
    // 详情走唯一链路：apiService → tauriAdapter → tauriApi（单次转换，含响应头/响应体/状态码）
    const fullData = await apiService.getRequestDetail(request.id)

    if (fullData) {
      // 详情字段覆盖列表行，保证响应面板拿到完整数据
      selectedRequest.value = { ...request, ...fullData }
      console.log('代理模块 - 选中请求:', selectedRequest.value)
    } else {
      selectedRequest.value = request
      console.log('代理模块 - 选中请求（fallback）:', request)
    }
  } catch (error) {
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

.tab-content {
  @apply h-full w-full;
}

.proxy-auto-entry {
  @apply inline-flex items-center justify-center self-center w-7 h-7 rounded border border-gray-300
         bg-white text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-300
         transition-colors flex-none;
}
</style>