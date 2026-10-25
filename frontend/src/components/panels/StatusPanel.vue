<template>
  <div class="status-content">
    <!-- 代理状态栏 -->
    <GStatusBar variant="compact" background="light">
      <template #left>
        <div class="flex flex-col gap-2">
          <h4 class="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-0">代理状态</h4>
          <div class="flex flex-wrap gap-2">
            <GBadge 
              :variant="proxyStatus.running ? 'success' : 'secondary'"
              size="md"
            >
              <RiCheckboxCircleLine v-if="proxyStatus.running" size="16" class="mr-1" />
              <RiCloseCircleLine v-else size="16" class="mr-1" />
              {{ proxyStatus.running ? '运行中' : '已停止' }}
            </GBadge>
            <GBadge variant="info" size="md">
              <RiServerLine size="16" class="mr-1" />
              端口: {{ proxyStatus.port }}
            </GBadge>
          </div>
        </div>
      </template>
    </GStatusBar>

    <!-- 统计信息栏 -->
    <GStatusBar variant="default" background="light">
      <template #left>
        <div class="flex flex-col gap-2">
          <h4 class="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-0">{{ getStatsTitle() }}</h4>
          <div class="flex flex-wrap gap-2">
            <!-- 通用统计信息 -->
            <GBadge variant="success" size="md">
              <RiLineChartLine size="16" class="mr-1" />
              已捕获: {{ currentCaptureCount }} 个请求
            </GBadge>
            <GBadge variant="info" size="md">
              <RiTimeLine size="16" class="mr-1" />
              运行时间: {{ currentRuntime }}
            </GBadge>
            
            <!-- 重放器视图特有统计信息 -->
            <template v-if="isRepeaterView">
              <GBadge variant="warning" size="md">
                <RiRefreshLine size="16" class="mr-1" />
                重放请求: {{ repeaterStats.originalCount }} 个
              </GBadge>
              <GBadge variant="info" size="md">
                <RiHistoryLine size="16" class="mr-1" />
                重放历史: {{ repeaterStats.historyCount }} 个
              </GBadge>
              <GBadge variant="success" size="md">
                <RiCheckLine size="16" class="mr-1" />
                成功率: {{ repeaterStats.successRate }}%
              </GBadge>
            </template>
          </div>
        </div>
      </template>
    </GStatusBar>

    <!-- 系统信息栏 -->
    <GStatusBar variant="default" background="light">
      <template #left>
        <div class="flex flex-col gap-2">
          <h4 class="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-0">系统信息</h4>
          <div class="flex flex-wrap gap-2">
            <GBadge variant="warning" size="md">
              <RiComputerLine size="16" class="mr-1" />
              内存使用: {{ stats.memoryUsage }}
            </GBadge>
            <GBadge 
              :variant="wsConnected ? 'success' : 'secondary'"
              size="md"
            >
              <RiWifiLine size="16" class="mr-1" :class="!wsConnected && 'opacity-30'" />
              {{ wsConnected ? 'WebSocket已连接' : 'WebSocket断开' }}
            </GBadge>
          </div>
        </div>
      </template>
      <template #right>
        <div class="flex flex-col gap-1 text-sm text-gray-600">
          <div class="flex justify-between">
            <span>版本:</span>
            <span class="font-mono">v1.0.0</span>
          </div>
          <div class="flex justify-between">
            <span>构建:</span>
            <span class="font-mono">{{ buildTime }}</span>
          </div>
          <div class="flex justify-between">
            <span>Node.js:</span>
            <span class="font-mono">{{ nodeVersion }}</span>
          </div>
        </div>
      </template>
    </GStatusBar>

    <!-- 实时监控区域 -->
    <div class="status-group">
      <h4 class="status-section-title">实时监控</h4>
      <div class="monitoring-chart">
        <div class="chart-placeholder">
          <RiBarChartLine size="16" />
          <span>实时流量图表</span>
          <small>（开发中）</small>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { ProxyStatus, SystemStats } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import GStatusBar from '@/components/ui/display/GStatusBar.vue'
import GBadge from '@/components/ui/display/GBadge.vue'
import { 
  RiCheckboxCircleLine, RiCloseCircleLine, RiServerLine, RiLineChartLine, 
  RiTimeLine, RiRefreshLine, RiHistoryLine, RiCheckLine, RiComputerLine, 
  RiWifiLine, RiBarChartLine
} from '@remixicon/vue'

// Props
interface Props {
  currentView?: string
}

const props = withDefaults(defineProps<Props>(), {
  currentView: 'proxy-capture'
})

// 响应式数据
const proxyStatus = ref<ProxyStatus>({
  running: false,
  port: 8888,
  captureCount: 0
})

const stats = ref<SystemStats>({
  memoryUsage: '0 MB',
  runtime: '00:00:00',
  captureCount: 0
})

const buildTime = ref(new Date().toLocaleDateString())
const nodeVersion = ref('Unknown')
const startTime = ref<Date>(new Date())
const updateTimer = ref<number | null>(null)

// IPC 连接状态（代替已移除的 WebSocket 管理器）
const wsConnected = ref(false)

// 计算属性：是否为重放器视图
const isRepeaterView = computed(() => props.currentView === 'repeat-request')

// 重放器统计信息
const repeaterStats = ref({
  originalCount: 0,
  historyCount: 0,
  successRate: 0,
  lastReplayTime: null as Date | null
})

// 获取统计信息标题
const getStatsTitle = () => {
  return isRepeaterView.value ? '重放器统计' : '统计信息'
}

// 更新重放器统计信息
const updateRepeaterStats = () => {
  if (!isRepeaterView.value) return
  
  try {
    // 从localStorage获取重放器数据
    const stored = localStorage.getItem('goditing_repeater_data')
    if (stored) {
      const data = JSON.parse(stored)
      repeaterStats.value = {
        originalCount: data.originalRequests?.length || 0,
        historyCount: data.replayHistory?.length || 0,
        successRate: calculateSuccessRate(data.replayHistory || []),
        lastReplayTime: data.replayHistory?.length > 0 ? new Date(data.replayHistory[0].replayTime) : null
      }
    }
  } catch (error) {
    console.error('更新重放器统计信息失败:', error)
  }
}

// 计算重放成功率
const calculateSuccessRate = (history: any[]): number => {
  if (history.length === 0) return 0
  const successCount = history.filter(item => item.success !== false).length
  return Math.round((successCount / history.length) * 100)
}

// 计算属性：实时运行时间
const currentRuntime = computed(() => {
  if (!proxyStatus.value.running) return '00:00:00'
  return formatRuntime(Date.now() - startTime.value.getTime())
})

// 计算属性：实时请求数量（从请求存储中获取）
const currentCaptureCount = computed(() => {
  return requestsStore.requests.value.length
})

// 格式化运行时间
const formatRuntime = (ms: number): string => {
  const seconds = Math.floor((ms / 1000) % 60)
  const minutes = Math.floor((ms / (1000 * 60)) % 60)
  const hours = Math.floor(ms / (1000 * 60 * 60))
  
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

// 格式化内存使用量
const formatMemoryUsage = (): string => {
  if (typeof performance !== 'undefined' && (performance as any).memory) {
    const memory = (performance as any).memory
    const used = memory.usedJSHeapSize / 1024 / 1024
    return `${used.toFixed(1)} MB`
  }
  // 模拟内存使用量
  const baseUsage = 45 + (currentCaptureCount.value * 0.05)
  return `${baseUsage.toFixed(1)} MB`
}

// 设置默认状态数据
const setDefaultStatus = () => {
  proxyStatus.value = {
    running: false,
    port: 8888,
    captureCount: 0
  }
  
  stats.value = {
    memoryUsage: '0 MB',
    runtime: '00:00:00',
    captureCount: 0
  }
  
  console.log('设置默认状态数据，等待WebSocket推送')
}

// 实时更新系统统计
const updateSystemStats = () => {
  stats.value = {
    memoryUsage: formatMemoryUsage(),
    runtime: currentRuntime.value,
    captureCount: currentCaptureCount.value
  }
  
  // 如果是重放器视图，同时更新重放器统计
  if (isRepeaterView.value) {
    updateRepeaterStats()
  }
}

// 启动实时更新定时器
const startRealTimeUpdates = () => {
  // 每秒更新一次
  updateTimer.value = window.setInterval(() => {
    updateSystemStats()
  }, 1000)
}

// 停止实时更新定时器
const stopRealTimeUpdates = () => {
  if (updateTimer.value) {
    clearInterval(updateTimer.value)
    updateTimer.value = null
  }
}

// 通过IPC事件监听状态变化
const listenStatusViaIPC = () => {
  // 监听代理状态变化
  ipcApiService.onProxyStatusChanged((status: any) => {
    console.log('IPC收到代理状态更新:', status)
    const wasRunning = proxyStatus.value.running
    
    proxyStatus.value = {
      running: status.running,
      port: status.port,
      captureCount: status.captureCount || proxyStatus.value.captureCount
    }
    
    // 如果代理状态从停止变为运行，重置开始时间
    if (!wasRunning && status.running) {
      startTime.value = new Date()
      console.log('代理开始运行，重置计时器')
    }
    
    // 立即更新统计信息
    updateSystemStats()
  })
  
  // 监听新请求事件，更新计数
  ipcApiService.onRequestCaptured(() => {
    updateSystemStats()
  })
}

// 从API获取初始状态
const loadInitialStatus = async () => {
  try {
    const status = await ipcApiService.getProxyStatus()
    proxyStatus.value = status
    
    if (status.running && status.startTime) {
      startTime.value = status.startTime
    }
    
    // 立即更新统计信息
    updateSystemStats()
    console.log('✅ 成功加载初始代理状态')
  } catch (error) {
    console.warn('⚠️ 加载代理状态失败，使用默认值:', error)
  }
}

// 生命周期
onMounted(async () => {
  // 获取Node.js版本（如果可用）
  nodeVersion.value = typeof process !== 'undefined' && process.version 
    ? process.version 
    : 'Browser'
    
  // 设置默认状态数据
  setDefaultStatus()
  
  // 同步IPC连接状态
  wsConnected.value = ipcApiService.isConnected
  
  // 通过IPC监听状态变化
  listenStatusViaIPC()
  
  // 加载初始状态
  await loadInitialStatus()
  
  // 如果IPC已连接，立即开始实时更新
  if (ipcApiService.isConnected) {
    startRealTimeUpdates()
  }
})

onUnmounted(() => {
  stopRealTimeUpdates()
})
</script>

<style scoped>
.status-content {
  @apply h-full overflow-y-auto p-4 flex flex-col gap-4;
}


.status-group {
  @apply flex flex-col gap-3;
}

.monitoring-chart {
  @apply h-32 border border-gray-200 rounded-lg bg-gray-50;
}

.chart-placeholder {
  @apply h-full flex flex-col items-center justify-center text-gray-500 gap-2;
}

.chart-placeholder svg {
  @apply text-3xl opacity-60;
}

.chart-placeholder small {
  @apply text-xs opacity-80;
}

/* 响应式设计已通过TailwindCSS类实现 */
</style>