<template>
  <div class="status-bar">
    <div class="status-left">
      <div class="app-title">
        <RiShieldCheckLine size="20" class="text-blue-600 mr-2" />
        <span class="font-semibold">叮咚 HTTP代理抓包工具</span>
      </div>
    </div>
    
    <div class="status-center">
      <div class="status-item">
        <RiServerLine size="16" class="text-green-500 mr-1" />
        <span>代理状态: </span>
        <span :class="proxyStatusClass">{{ proxyStatusText }}</span>
      </div>
      
      <!-- 使用新的网络端点显示组件 -->
      <NetworkEndpointDisplay />
      
      <!-- 使用新的HTTP统计显示组件 -->
      <HttpStatsDisplay />
    </div>
    
    <div class="status-right">
      <div class="status-item">
        <RiCpuLine size="16" class="text-purple-500 mr-1" />
        <span>内存: {{ memoryUsage }}</span>
      </div>
      
      <div class="status-item">
        <RiTimeLine size="16" class="text-gray-500 mr-1" />
        <span>{{ currentTime }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import NetworkEndpointDisplay from '@/components/status/NetworkEndpointDisplay.vue'
import HttpStatsDisplay from '@/components/status/HttpStatsDisplay.vue'
import { RiShieldCheckLine, RiServerLine, RiCpuLine, RiTimeLine } from '@remixicon/vue'

// 响应式数据
const proxyStatus = ref(false)
const memoryUsage = ref('0 MB')
const currentTime = ref('')

// 计算属性
const proxyStatusText = computed(() => proxyStatus.value ? '运行中' : '已停止')
const proxyStatusClass = computed(() => ({
  'text-green-600 font-medium': proxyStatus.value,
  'text-red-600 font-medium': !proxyStatus.value
}))

// 定时器
let statusTimer: NodeJS.Timeout | null = null
let timeTimer: NodeJS.Timeout | null = null

// 更新代理状态
const updateProxyStatus = async () => {
  try {
    const status = await ipcApiService.getProxyStatus()
    proxyStatus.value = status.running
  } catch (error) {
    console.warn('获取代理状态失败:', error)
  }
}

// 更新系统统计
const updateSystemStats = async () => {
  try {
    const stats = await ipcApiService.getStatistics()
    memoryUsage.value = formatMemory(stats.memoryUsage || 0)
  } catch (error) {
    console.warn('获取统计信息失败:', error)
  }
}

// 更新当前时间
const updateCurrentTime = () => {
  const now = new Date()
  currentTime.value = now.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

// 格式化内存大小
const formatMemory = (bytes: number): string => {
  if (bytes === 0) return '0 MB'
  const mb = bytes / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
}

// 生命周期
onMounted(() => {
  // 初始化数据
  updateProxyStatus()
  updateSystemStats()
  updateCurrentTime()
  
  // 启动定时器
  statusTimer = setInterval(() => {
    updateProxyStatus()
    updateSystemStats()
  }, 2000) // 每2秒更新一次状态
  
  timeTimer = setInterval(updateCurrentTime, 1000) // 每秒更新时间
})

onUnmounted(() => {
  if (statusTimer) {
    clearInterval(statusTimer)
  }
  if (timeTimer) {
    clearInterval(timeTimer)
  }
})
</script>

<style scoped>
.status-bar {
  @apply h-full w-full bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between text-sm;
}

.status-left,
.status-center,
.status-right {
  @apply flex items-center gap-4;
}

.status-center {
  @apply flex-1 justify-center;
}

.app-title {
  @apply flex items-center text-lg;
}

.status-item {
  @apply flex items-center text-gray-600;
}
</style>