<template>
  <div class="network-endpoint-display">
    <!-- 紧凑模式：显示主要端点 -->
    <div 
      v-if="!expanded"
      class="endpoint-compact"
      :style="scaleStyle"
      @click="handleLeftClick"
      @contextmenu="handleRightClick"
      :title="scaleTooltip"
    >
      <div class="endpoint-item primary">
        <RiGlobalLine size="14" class="text-blue-500 mr-1" />
        <span class="endpoint-text">{{ primaryEndpoint }}</span>
      </div>
      <div v-if="additionalCount > 0" class="additional-count">
        <span class="count-badge">+{{ additionalCount }}</span>
      </div>
    </div>

    <!-- 展开模式：显示所有端点 -->
    <div 
      v-else
      class="endpoint-expanded"
      :style="scaleStyle"
      @click="handleLeftClick"
      @contextmenu="handleRightClick"
      :title="scaleTooltip"
    >
      <div 
        v-for="(endpoint, index) in formattedEndpoints"
        :key="`${endpoint.ip}:${endpoint.port}`"
        class="endpoint-item"
        :class="{ 'primary': index === 0 }"
      >
        <component :is="getEndpointIconComponent(endpoint)" size="14" :class="['mr-1', getEndpointIconClass(endpoint)]" />
        <span class="endpoint-text">{{ endpoint.display }}</span>
        <span v-if="endpoint.status" class="status-indicator" :class="endpoint.status">●</span>
      </div>
    </div>

    <!-- 展开/收起按钮 -->
    <button 
      v-if="endpoints.length > 1"
      class="expand-toggle"
      @click="toggleExpanded"
      :title="expanded ? '收起' : '展开所有端点'"
    >
      <RiArrowUpSLine v-if="expanded" size="14" />
      <RiArrowDownSLine v-else size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useScaleControl, getScaleTooltip, formatScaleText } from '@/composables/useScaleControl'
import { ipcApiService } from '@/services/api/ipcApiService'
import { RiGlobalLine, RiArrowUpSLine, RiArrowDownSLine, RiHomeLine, RiComputerLine } from '@remixicon/vue'

// 网络端点接口
interface NetworkEndpoint {
  ip: string
  port: number
  protocol: 'HTTP' | 'HTTPS' | 'WebSocket'
  status: 'active' | 'inactive' | 'error'
  isMain?: boolean
}

// 缩放控制
const {
  currentScale,
  scaleStyle,
  handleLeftClick,
  handleRightClick,
  getNextScale
} = useScaleControl('network-endpoint-scale')

// 展开状态
const expanded = ref(false)

// 网络端点数据
const endpoints = ref<NetworkEndpoint[]>([
  { ip: '127.0.0.1', port: 8888, protocol: 'HTTP', status: 'active', isMain: true },
  { ip: '0.0.0.0', port: 8888, protocol: 'HTTP', status: 'active' },
  { ip: '192.168.31.23', port: 8888, protocol: 'HTTP', status: 'active' }
])

// 格式化端点显示
const formattedEndpoints = computed(() => {
  return endpoints.value.map(endpoint => ({
    ...endpoint,
    display: formatEndpointDisplay(endpoint)
  }))
})

// 主要端点（第一个或标记为主要的）
const primaryEndpoint = computed(() => {
  const primary = endpoints.value.find(e => e.isMain) || endpoints.value[0]
  return primary ? formatEndpointDisplay(primary) : '未配置'
})

// 额外端点数量
const additionalCount = computed(() => Math.max(0, endpoints.value.length - 1))

// 缩放提示文本
const scaleTooltip = computed(() => {
  const baseTooltip = `网络监听端点 ${formatScaleText(currentScale.value)}`
  const scaleTooltip = getScaleTooltip(currentScale.value, getNextScale())
  return `${baseTooltip}\n\n${scaleTooltip}`
})

// 格式化端点显示文本
const formatEndpointDisplay = (endpoint: NetworkEndpoint): string => {
  const ip = formatIpDisplay(endpoint.ip)
  return `${ip}:${endpoint.port}`
}

// 格式化IP显示
const formatIpDisplay = (ip: string): string => {
  switch (ip) {
    case '0.0.0.0':
      return '全部网口'
    case '127.0.0.1':
      return '本地'
    case '::1':
      return '本地IPv6'
    default:
      // 显示私有IP的最后一段
      if (ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
        const parts = ip.split('.')
        return `${parts[0]}.${parts[1]}.*.${parts[3]}`
      }
      return ip
  }
}

// 获取端点图标
const getEndpointIconComponent = (endpoint: NetworkEndpoint & { display: string }) => {
  if (endpoint.ip === '0.0.0.0') {
    return RiGlobalLine
  } else if (endpoint.ip === '127.0.0.1' || endpoint.ip === '::1') {
    return RiHomeLine
  } else {
    return RiComputerLine
  }
}

const getEndpointIconClass = (endpoint: NetworkEndpoint & { display: string }) => {
  if (endpoint.ip === '0.0.0.0') {
    return 'text-green-500'
  } else if (endpoint.ip === '127.0.0.1' || endpoint.ip === '::1') {
    return 'text-blue-500'
  } else {
    return 'text-purple-500'
  }
}

// 切换展开状态
const toggleExpanded = () => {
  expanded.value = !expanded.value
  // 保存展开状态
  localStorage.setItem('network-endpoint-expanded', expanded.value.toString())
}

// 更新网络端点信息
const updateEndpoints = async () => {
  try {
    const status = await ipcApiService.getProxyStatus()
    
    // 更新端点状态
    if (status.endpoints && Array.isArray(status.endpoints)) {
      endpoints.value = status.endpoints.map((ep: any) => ({
        ip: ep.ip || '127.0.0.1',
        port: ep.port || 8888,
        protocol: ep.protocol || 'HTTP',
        status: ep.running ? 'active' : 'inactive',
        isMain: ep.isMain || false
      }))
    } else {
      // 默认端点
      endpoints.value = [
        {
          ip: status.host || '127.0.0.1',
          port: status.port || endpoints.value[0]?.port || 8888,
          protocol: 'HTTP',
          status: status.running ? 'active' : 'inactive',
          isMain: true
        }
      ]
    }
  } catch (error) {
    console.warn('获取网络端点信息失败:', error)
    // 保持默认值
  }
}

// 定时器
let updateTimer: NodeJS.Timeout | null = null

// 生命周期
onMounted(async () => {
  // 恢复展开状态
  const savedExpanded = localStorage.getItem('network-endpoint-expanded')
  if (savedExpanded) {
    expanded.value = savedExpanded === 'true'
  }
  
  // 初始化端点信息
  await updateEndpoints()
  
  // 定时更新
  updateTimer = setInterval(updateEndpoints, 5000) // 每5秒更新一次
})

onUnmounted(() => {
  if (updateTimer) {
    clearInterval(updateTimer)
  }
})
</script>

<style scoped>
.network-endpoint-display {
  @apply relative flex items-center gap-2;
}

.endpoint-compact,
.endpoint-expanded {
  @apply flex items-center gap-2 px-2 py-1 bg-gray-50 rounded cursor-pointer
         hover:bg-gray-100 transition-all duration-200 select-none;
}

.endpoint-compact {
  @apply flex-row;
}

.endpoint-expanded {
  @apply flex-col items-start gap-1 py-2;
}

.endpoint-item {
  @apply flex items-center gap-1 text-sm text-gray-600;
}

.endpoint-item.primary {
  @apply font-medium text-gray-800;
}

.endpoint-text {
  @apply font-mono;
}

.additional-count {
  @apply flex items-center;
}

.count-badge {
  @apply text-xs bg-blue-100 text-blue-700 px-1 rounded font-medium;
}

.status-indicator {
  @apply text-xs;
}

.status-indicator.active {
  @apply text-green-500;
}

.status-indicator.inactive {
  @apply text-gray-400;
}

.status-indicator.error {
  @apply text-red-500;
}

.expand-toggle {
  @apply p-1 text-xs text-gray-400 hover:text-gray-600 transition-colors;
}

/* 缩放时的流畅过渡 */
.endpoint-compact,
.endpoint-expanded {
  transition: transform 0.2s ease-out, background-color 0.2s ease;
}

/* 响应式调整 */
@media (max-width: 768px) {
  .endpoint-expanded {
    @apply px-1 py-1;
  }
  
  .endpoint-item {
    @apply text-xs;
  }
  
  .endpoint-text {
    @apply text-xs;
  }
}
</style>