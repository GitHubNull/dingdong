<template>
  <div class="http-stats-display">
    <!-- 紧凑模式：显示核心统计 -->
    <div 
      v-if="!expanded"
      class="stats-compact"
      :style="scaleStyle"
      @click="handleLeftClick"
      @contextmenu="handleRightClick"
      :title="scaleTooltip"
    >
      <div class="stat-item primary">
        <RiListUnordered size="14" class="text-blue-500 mr-1" />
        <span class="stat-label">请求:</span>
        <span class="stat-value">{{ stats.totalRequests }}</span>
      </div>
      <div class="stat-item">
        <RiCheckboxCircleLine size="14" class="text-green-500 mr-1" />
        <span class="stat-value">{{ stats.successfulResponses }}</span>
      </div>
      <div v-if="stats.errorResponses > 0" class="stat-item error">
        <RiErrorWarningLine size="14" class="text-red-500 mr-1" />
        <span class="stat-value">{{ stats.errorResponses }}</span>
      </div>
    </div>

    <!-- 展开模式：显示详细统计 -->
    <div 
      v-else
      class="stats-expanded"
      :style="scaleStyle"
      @click="handleLeftClick"
      @contextmenu="handleRightClick"
      :title="scaleTooltip"
    >
      <div class="stat-group">
        <div class="stat-item">
          <RiSendPlaneLine size="14" class="text-blue-500 mr-1" />
          <span class="stat-label">请求报文:</span>
          <span class="stat-value">{{ stats.totalRequests }}</span>
        </div>
        <div class="stat-item">
          <RiReplyLine size="14" class="text-green-500 mr-1" />
          <span class="stat-label">响应报文:</span>
          <span class="stat-value">{{ stats.totalResponses }}</span>
        </div>
      </div>
      
      <div class="stat-group">
        <div class="stat-item success">
          <RiCheckboxCircleLine size="14" class="text-green-500 mr-1" />
          <span class="stat-label">成功响应:</span>
          <span class="stat-value">{{ stats.successfulResponses }}</span>
          <span class="stat-percent">({{ successPercent }}%)</span>
        </div>
        <div class="stat-item error">
          <RiCloseCircleLine size="14" class="text-red-500 mr-1" />
          <span class="stat-label">错误响应:</span>
          <span class="stat-value">{{ stats.errorResponses }}</span>
          <span class="stat-percent">({{ errorPercent }}%)</span>
        </div>
      </div>
      
      <div class="stat-group">
        <div class="stat-item">
          <RiTimeLine size="14" class="text-gray-500 mr-1" />
          <span class="stat-label">平均响应时间:</span>
          <span class="stat-value">{{ averageResponseTime }}ms</span>
        </div>
        <div class="stat-item">
          <RiSpeedLine size="14" class="text-purple-500 mr-1" />
          <span class="stat-label">请求速率:</span>
          <span class="stat-value">{{ requestRate }}/分</span>
        </div>
      </div>
    </div>

    <!-- 展开/收起按钮 -->
    <button 
      class="expand-toggle"
      @click="toggleExpanded"
      :title="expanded ? '收起详细统计' : '展开详细统计'"
    >
      <RiArrowUpSLine v-if="expanded" size="14" />
      <RiArrowDownSLine v-else size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useScaleControl, getScaleTooltip, formatScaleText } from '@/composables/useScaleControl'
import { requestsStore } from '@/stores/requests'
import { 
  RiListUnordered, RiCheckboxCircleLine, RiErrorWarningLine, 
  RiSendPlaneLine, RiReplyLine, RiTimeLine, RiSpeedLine,
  RiArrowUpSLine, RiArrowDownSLine, RiCloseCircleLine
} from '@remixicon/vue'

// HTTP统计数据接口
interface HttpStats {
  totalRequests: number
  totalResponses: number
  successfulResponses: number
  errorResponses: number
  averageResponseTime: number
  requestRate: number
  lastUpdateTime: Date
}

// 缩放控制
const {
  currentScale,
  scaleStyle,
  handleLeftClick,
  handleRightClick,
  getNextScale
} = useScaleControl('http-stats-scale')

// 展开状态
const expanded = ref(false)

// 统计数据
const stats = ref<HttpStats>({
  totalRequests: 0,
  totalResponses: 0,
  successfulResponses: 0,
  errorResponses: 0,
  averageResponseTime: 0,
  requestRate: 0,
  lastUpdateTime: new Date()
})

// 计算属性
const successPercent = computed(() => {
  if (stats.value.totalResponses === 0) return 0
  return Math.round((stats.value.successfulResponses / stats.value.totalResponses) * 100)
})

const errorPercent = computed(() => {
  if (stats.value.totalResponses === 0) return 0
  return Math.round((stats.value.errorResponses / stats.value.totalResponses) * 100)
})

const averageResponseTime = computed(() => {
  return Math.round(stats.value.averageResponseTime)
})

const requestRate = computed(() => {
  return Math.round(stats.value.requestRate)
})

// 缩放提示文本
const scaleTooltip = computed(() => {
  const baseTooltip = `HTTP统计信息 ${formatScaleText(currentScale.value)}`
  const scaleTooltip = getScaleTooltip(currentScale.value, getNextScale())
  const lastUpdate = stats.value.lastUpdateTime.toLocaleTimeString()
  return `${baseTooltip}\n最后更新: ${lastUpdate}\n\n${scaleTooltip}`
})

// 切换展开状态
const toggleExpanded = () => {
  expanded.value = !expanded.value
  // 保存展开状态
  localStorage.setItem('http-stats-expanded', expanded.value.toString())
}

// 计算HTTP统计数据
const calculateStats = () => {
  const requests = requestsStore.requests.value
  
  if (requests.length === 0) {
    stats.value = {
      totalRequests: 0,
      totalResponses: 0,
      successfulResponses: 0,
      errorResponses: 0,
      averageResponseTime: 0,
      requestRate: 0,
      lastUpdateTime: new Date()
    }
    return
  }

  // 基础统计
  const totalRequests = requests.length
  const responsesWithStatus = requests.filter(req => req.statusCode !== undefined && req.statusCode !== null)
  const totalResponses = responsesWithStatus.length

  // 成功和错误响应统计
  const successfulResponses = responsesWithStatus.filter(req => {
    const status = req.statusCode || 0
    return status >= 200 && status < 400
  }).length

  const errorResponses = responsesWithStatus.filter(req => {
    const status = req.statusCode || 0
    return status >= 400
  }).length

  // 平均响应时间计算
  const responsesWithTime = requests.filter(req => req.responseTime !== undefined && req.responseTime !== null)
  const averageResponseTime = responsesWithTime.length > 0
    ? responsesWithTime.reduce((sum, req) => sum + (req.responseTime || 0), 0) / responsesWithTime.length
    : 0

  // 请求速率计算（过去一分钟的请求数）
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000)
  const recentRequests = requests.filter(req => {
    if (!req.timestamp) return false
    const requestTime = new Date(req.timestamp)
    return requestTime > oneMinuteAgo
  })
  const requestRate = recentRequests.length

  // 更新统计数据
  stats.value = {
    totalRequests,
    totalResponses,
    successfulResponses,
    errorResponses,
    averageResponseTime,
    requestRate,
    lastUpdateTime: new Date()
  }
}

// 定时器
let updateTimer: NodeJS.Timeout | null = null

// 生命周期
onMounted(() => {
  // 恢复展开状态
  const savedExpanded = localStorage.getItem('http-stats-expanded')
  if (savedExpanded) {
    expanded.value = savedExpanded === 'true'
  }
  
  // 初始化统计
  calculateStats()
  
  // 定时更新统计数据
  updateTimer = setInterval(calculateStats, 2000) // 每2秒更新一次
})

onUnmounted(() => {
  if (updateTimer) {
    clearInterval(updateTimer)
  }
})
</script>

<style scoped>
.http-stats-display {
  @apply relative flex items-center gap-2;
}

.stats-compact,
.stats-expanded {
  @apply flex gap-3 px-2 py-1 bg-gray-50 rounded cursor-pointer
         hover:bg-gray-100 transition-all duration-200 select-none;
}

.stats-compact {
  @apply flex-row items-center;
}

.stats-expanded {
  @apply flex-col items-start gap-2 py-2;
}

.stat-group {
  @apply flex flex-col gap-1;
}

.stat-item {
  @apply flex items-center gap-1 text-sm text-gray-600;
}

.stat-item.primary {
  @apply font-medium text-gray-800;
}

.stat-item.success {
  @apply text-green-700;
}

.stat-item.error {
  @apply text-red-700;
}

.stat-label {
  @apply text-xs;
}

.stat-value {
  @apply font-mono font-medium;
}

.stat-percent {
  @apply text-xs text-gray-500;
}

.expand-toggle {
  @apply p-1 text-xs text-gray-400 hover:text-gray-600 transition-colors;
}

/* 缩放时的流畅过渡 */
.stats-compact,
.stats-expanded {
  transition: transform 0.2s ease-out, background-color 0.2s ease;
}

/* 响应式调整 */
@media (max-width: 768px) {
  .stats-expanded {
    @apply px-1 py-1 gap-1;
  }
  
  .stat-group {
    @apply gap-0;
  }
  
  .stat-item {
    @apply text-xs;
  }
  
  .stat-label,
  .stat-value,
  .stat-percent {
    @apply text-xs;
  }
}
</style>