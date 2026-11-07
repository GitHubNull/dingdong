<template>
  <GToolbar variant="default" background="light" :bordered="true">
    <template #left>
      <div class="flex">
        <GButton 
          :variant="activeTab === 'proxy-capture' ? 'primary' : 'secondary'"
          @click="switchTab('proxy-capture')"
          size="sm"
        >
          <RiGlobalLine class="mr-2" size="16" />
          代理抓包
        </GButton>
        <GButton 
          :variant="activeTab === 'repeater' ? 'primary' : 'secondary'"
          @click="switchTab('repeater')"
          size="sm"
        >
          <RiRefreshLine class="mr-2" size="16" />
          请求重放
        </GButton>
      </div>
    </template>

    <template #right>
      <div class="flex items-center gap-3">
        <GButton 
          id="startBtn"
          variant="success"
          :disabled="proxyRunning"
          @click="startProxy"
          size="sm"
        >
          <RiPlayLine class="mr-1" size="16" />
          启动代理
        </GButton>
        
        <GButton 
          id="stopBtn"
          variant="danger"
          :disabled="!proxyRunning"
          @click="stopProxy"
          size="sm"
        >
          <RiStopLine class="mr-1" size="16" />
          停止代理
        </GButton>

        <div class="w-px h-6 bg-gray-300 mx-2"></div>

        <div class="flex items-center gap-2">
          <RiRecordCircleLine size="12" :class="statusIconClass" />
          <span class="text-sm font-medium" :class="statusTextClass">{{ statusText }}</span>
        </div>

        <div class="flex items-center gap-2 text-sm text-gray-700">
          <RiRouterLine size="16" class="text-blue-400" />
          <span>端口:</span>
          <GInput 
            v-model="proxyPort"
            type="number"
            :min="1024"
            :max="65535"
            :disabled="proxyRunning"
            size="sm"
            style="width: 80px"
            placeholder="8888"
          />
        </div>

        <GButton 
          :variant="dragLocked ? 'warning' : 'secondary'"
          @click="toggleDragLock"
          :title="dragLocked ? '解锁拖拽' : '锁定拖拽'"
          size="sm"
        >
          <RiLockLine v-if="dragLocked" class="mr-1" size="16" />
          <RiLockUnlockLine v-else class="mr-1" size="16" />
          {{ dragLocked ? '已锁定' : '未锁定' }}
        </GButton>

        <div class="w-px h-6 bg-gray-300 mx-2"></div>

        <GButton 
          variant="info"
          @click="gotoIconTest"
          title="图标测试页面"
          size="sm"
        >
          <RiPaletteLine class="mr-1" size="16" />
          图标测试
        </GButton>
      </div>
    </template>
  </GToolbar>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ipcApiService } from '../../services/api/ipcApiService'
import GToolbar from '@/components/ui/display/GToolbar.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import { useUIStore } from '@/stores/useUIStore'
import { 
  RiGlobalLine, RiRefreshLine, RiPlayLine, RiStopLine, 
  RiRecordCircleLine, RiRouterLine, RiLockLine, RiLockUnlockLine, RiPaletteLine
} from '@remixicon/vue'

// Props and Emits
const emit = defineEmits<{
  toggleDragLock: [locked: boolean]
}>()

// 使用全局UI store
const uiStore = useUIStore()
const router = useRouter()

// 响应式数据
const dragLocked = ref(true) // 默认为锁定状态
const activeTab = computed(() => uiStore.currentView)
const proxyRunning = ref(false)
const proxyPort = ref('8888') // 使用后端的实际端口

// 计算属性
const statusText = computed(() => {
  return proxyRunning.value ? '在线' : '离线'
})

const statusIconClass = computed(() => {
  return proxyRunning.value ? 'text-success-500' : 'text-danger-500'
})

const statusTextClass = computed(() => {
  return proxyRunning.value ? 'text-success-500' : 'text-danger-500'
})

// 检查当前代理状态
const checkProxyStatus = async () => {
  try {
    const status = await ipcApiService.getProxyStatus()
    proxyRunning.value = status.running
    proxyPort.value = String(status.port)
    console.log('初始代理状态:', status)
  } catch (error) {
    console.error('获取代理状态失败:', error)
    // 设置默认状态
    proxyRunning.value = false
    proxyPort.value = '8888'
  }
}

// 通过IPC事件监听代理状态变化
const listenProxyStatusViaIPC = () => {
  console.log('设置IPC代理状态监听器')
  
  ipcApiService.onProxyStatusChanged((status: any) => {
    console.log('🔄 IPC收到代理状态更新:', {
      原始状态: status,
      当前前端状态: { running: proxyRunning.value, port: parseInt(proxyPort.value) }
    })
    
    // 更新前端状态
    const oldRunning = proxyRunning.value
    proxyRunning.value = status.running
    proxyPort.value = String(status.port)
    
    console.log('🔄 状态已更新:', {
      从: { running: oldRunning, port: proxyPort.value },
      到: { running: proxyRunning.value, port: parseInt(proxyPort.value) }
    })
  })
}

// 方法
const switchTab = (tab: string) => {
  // 直接更新全局store，确保状态同步
  uiStore.setCurrentView(tab as 'proxy-capture' | 'repeater' | 'settings')
  console.log('切换到视图:', tab)
}

const toggleDragLock = () => {
  dragLocked.value = !dragLocked.value
  emit('toggleDragLock', dragLocked.value)
  console.log('切换拖拽锁定状态:', dragLocked.value)
}

const gotoIconTest = () => {
  router.push('/icon-test')
}

const startProxy = async () => {
  try {
    console.log('正在启动代理...')
    await ipcApiService.startProxy()
    console.log('代理启动请求已发送，等待WebSocket状态更新')
  } catch (error) {
    console.error('启动代理失败:', error)
  }
}

const stopProxy = async () => {
  try {
    console.log('正在停止代理...')
    await ipcApiService.stopProxy()
    console.log('代理停止请求已发送，等待WebSocket状态更新')
  } catch (error) {
    console.error('停止代理失败:', error)
  }
}

// 生命周期
onMounted(async () => {
  console.log('🚀 ToolbarPanel初始化开始')
  
  // 先设置IPC监听器（即使未连接，监听器也会被保存）
  listenProxyStatusViaIPC()
  
  // 然后检查当前代理状态
  await checkProxyStatus()
  
  console.log('✅ ToolbarPanel初始化完成')
})

onUnmounted(() => {
  // WebSocket会在全局层面管理，这里不需要特别处理
})
</script>

<style scoped>
/* 只保留必要的自定义样式 */
</style>