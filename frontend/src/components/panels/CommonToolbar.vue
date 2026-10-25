<template>
  <div class="common-toolbar">
    <!-- 代理控制区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiPlayCircleLine size="16" class="text-green-600 mr-2" />
        <span class="font-medium">代理控制</span>
      </div>
      
      <div class="section-content">
        <button 
          class="toolbar-btn" 
          :class="{ 'success': isProxyRunning, 'danger': !isProxyRunning }"
          @click="toggleProxy"
        >
          <RiStopLine v-if="isProxyRunning" size="16" class="mr-2" />
          <RiPlayLine v-else size="16" class="mr-2" />
          {{ isProxyRunning ? '停止代理' : '启动代理' }}
        </button>
        
        <div class="input-group">
          <label class="label">代理端口:</label>
          <input 
            v-model.number="proxyPort" 
            type="number" 
            class="input-field"
            :disabled="isProxyRunning"
            min="1024"
            max="65535"
          />
        </div>
        
        <button class="toolbar-btn" @click="openProxySettings">
          <RiSettings3Line size="16" class="mr-2" />
          代理设置
        </button>
      </div>
    </div>

    <!-- 请求操作区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiListUnordered size="16" class="text-blue-600 mr-2" />
        <span class="font-medium">请求操作</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="refreshRequests">
          <RiRefreshLine size="16" class="mr-2" />
          刷新列表
        </button>
        
        <button class="toolbar-btn" @click="clearAllRequests">
          <RiDeleteBinLine size="16" class="mr-2" />
          清空请求
        </button>
        
        <button class="toolbar-btn" @click="exportRequests">
          <RiDownloadLine size="16" class="mr-2" />
          导出请求
        </button>
        
        <button class="toolbar-btn" @click="importRequests">
          <RiUploadLine size="16" class="mr-2" />
          导入请求
        </button>
      </div>
    </div>

    <!-- 过滤器区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiFilterLine size="16" class="text-purple-600 mr-2" />
        <span class="font-medium">过滤器</span>
      </div>
      
      <div class="section-content">
        <div class="input-group">
          <label class="label">URL关键字:</label>
          <input 
            v-model="filters.urlKeyword" 
            type="text" 
            class="input-field"
            placeholder="输入URL关键字"
            @input="applyFilters"
          />
        </div>
        
        <div class="input-group">
          <label class="label">请求方法:</label>
          <select v-model="filters.method" class="input-field" @change="applyFilters">
            <option value="">全部</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
            <option value="PATCH">PATCH</option>
          </select>
        </div>
        
        <div class="input-group">
          <label class="label">状态码:</label>
          <select v-model="filters.statusCode" class="input-field" @change="applyFilters">
            <option value="">全部</option>
            <option value="2xx">2xx 成功</option>
            <option value="3xx">3xx 重定向</option>
            <option value="4xx">4xx 客户端错误</option>
            <option value="5xx">5xx 服务器错误</option>
          </select>
        </div>
        
        <button class="toolbar-btn" @click="clearFilters">
          <RiCloseLine size="16" class="mr-2" />
          清空过滤
        </button>
      </div>
    </div>

    <!-- 工具区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiToolsLine size="16" class="text-yellow-600 mr-2" />
        <span class="font-medium">工具</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="openCertificateManager">
          <RiShieldCheckLine size="16" class="mr-2" />
          证书管理
        </button>
        
        <button class="toolbar-btn" @click="openLogViewer">
          <RiFileTextLine size="16" class="mr-2" />
          日志查看
        </button>
        
        <button class="toolbar-btn" @click="openNetworkAnalyzer">
          <RiLineChartLine size="16" class="mr-2" />
          网络分析
        </button>
        
        <button class="toolbar-btn" @click="openHelp">
          <RiQuestionLine size="16" class="mr-2" />
          帮助文档
        </button>
        
        <button class="toolbar-btn" @click="gotoIconTest">
          <RiPaletteLine size="16" class="mr-2" />
          图标测试
        </button>
      </div>
    </div>

    <!-- 统计信息 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiBarChartLine size="16" class="text-indigo-600 mr-2" />
        <span class="font-medium">统计信息</span>
      </div>
      
      <div class="section-content">
        <div class="stats-grid">
          <div class="stat-item">
            <span class="stat-label">总请求数:</span>
            <span class="stat-value">{{ stats.totalRequests }}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">成功率:</span>
            <span class="stat-value">{{ stats.successRate }}%</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">平均响应时间:</span>
            <span class="stat-value">{{ stats.avgResponseTime }}ms</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">数据传输:</span>
            <span class="stat-value">{{ formatBytes(stats.totalBytes) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ipcApiService } from '@/services/api/ipcApiService'
import { 
  RiPlayCircleLine, RiStopLine, RiPlayLine, RiSettings3Line, 
  RiListUnordered, RiRefreshLine, RiDeleteBinLine, RiDownloadLine, 
  RiUploadLine, RiFilterLine, RiCloseLine, RiToolsLine, 
  RiShieldCheckLine, RiFileTextLine, RiLineChartLine, 
  RiQuestionLine, RiPaletteLine, RiBarChartLine
} from '@remixicon/vue'

// 路由
const router = useRouter()

// 代理状态
const isProxyRunning = ref(false)
const proxyPort = ref(8888)

// 过滤器
const filters = reactive({
  urlKeyword: '',
  method: '',
  statusCode: ''
})

// 统计信息
const stats = reactive({
  totalRequests: 0,
  successRate: 0,
  avgResponseTime: 0,
  totalBytes: 0
})

// 定时器
let statsTimer: NodeJS.Timeout | null = null

// 代理控制方法
const toggleProxy = async () => {
  try {
    if (isProxyRunning.value) {
      await ipcApiService.stopProxy()
      isProxyRunning.value = false
      console.log('代理已停止')
    } else {
      await ipcApiService.startProxy(proxyPort.value)
      isProxyRunning.value = true
      console.log('代理已启动，端口:', proxyPort.value)
    }
  } catch (error) {
    console.error('代理操作失败:', error)
    alert('代理操作失败: ' + (error as Error).message)
  }
}

const openProxySettings = () => {
  console.log('打开代理设置')
  // 这里可以打开设置弹窗
}

// 请求操作方法
const refreshRequests = () => {
  console.log('刷新请求列表')
  updateStats()
  // 发射事件通知父组件刷新
  emitEvent('refresh-requests')
}

const clearAllRequests = async () => {
  if (!confirm('确定要清空所有请求吗？此操作无法撤销。')) return
  
  try {
    await ipcApiService.clearAllRequests()
    console.log('所有请求已清空')
    updateStats()
    emitEvent('clear-requests')
  } catch (error) {
    console.error('清空请求失败:', error)
    alert('清空请求失败: ' + (error as Error).message)
  }
}

const exportRequests = () => {
  console.log('导出请求')
  emitEvent('export-requests')
}

const importRequests = () => {
  console.log('导入请求')
  emitEvent('import-requests')
}

// 过滤器方法
const applyFilters = () => {
  console.log('应用过滤器:', filters)
  emitEvent('filter-change', filters)
}

const clearFilters = () => {
  filters.urlKeyword = ''
  filters.method = ''
  filters.statusCode = ''
  applyFilters()
}

// 工具方法
const openCertificateManager = () => {
  console.log('打开证书管理')
  // 这里可以打开证书管理弹窗
}

const openLogViewer = () => {
  console.log('打开日志查看器')
  // 这里可以打开日志查看弹窗
}

const openNetworkAnalyzer = () => {
  console.log('打开网络分析器')
  // 这里可以打开网络分析弹窗
}

const openHelp = () => {
  console.log('打开帮助文档')
  window.open('https://docs.example.com', '_blank')
}

const gotoIconTest = () => {
  router.push('/icon-test')
}

// 统计信息更新
const updateStats = async () => {
  try {
    const statistics = await ipcApiService.getStatistics()
    stats.totalRequests = statistics.totalRequests || 0
    stats.successRate = statistics.successRate || 0
    stats.avgResponseTime = statistics.avgResponseTime || 0
    stats.totalBytes = statistics.totalBytes || 0
  } catch (error) {
    console.warn('获取统计信息失败:', error)
  }
}

// 工具函数
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

// 事件发射
const emit = defineEmits<{
  'refresh-requests': []
  'clear-requests': []
  'export-requests': []
  'import-requests': []
  'filter-change': [filters: typeof filters]
}>()

const emitEvent = (eventName: string, payload?: any) => {
  emit(eventName as any, payload)
}

// 检查代理状态
const checkProxyStatus = async () => {
  try {
    const status = await ipcApiService.getProxyStatus()
    isProxyRunning.value = status.running
    proxyPort.value = status.port || 8888
  } catch (error) {
    console.warn('检查代理状态失败:', error)
  }
}

// 生命周期
onMounted(() => {
  // 初始化状态
  checkProxyStatus()
  updateStats()
  
  // 定时更新统计信息
  statsTimer = setInterval(updateStats, 3000)
})

onUnmounted(() => {
  if (statsTimer) {
    clearInterval(statsTimer)
  }
})
</script>

<style scoped>
.common-toolbar {
  @apply h-full w-full bg-white border-l border-gray-200 p-4 overflow-y-auto;
}

.toolbar-section {
  @apply mb-6;
}

.section-header {
  @apply flex items-center mb-3 pb-2 border-b border-gray-100;
}

.section-content {
  @apply space-y-3;
}

.toolbar-btn {
  @apply w-full flex items-center justify-start px-3 py-2 text-sm text-gray-700 
         bg-white border border-gray-200 rounded hover:bg-gray-50 hover:border-gray-300 
         transition-colors;
}

.toolbar-btn.success {
  @apply bg-green-600 text-white border-green-600 hover:bg-green-700 hover:border-green-700;
}

.toolbar-btn.danger {
  @apply bg-red-600 text-white border-red-600 hover:bg-red-700 hover:border-red-700;
}

.input-group {
  @apply space-y-1;
}

.label {
  @apply text-xs font-medium text-gray-600;
}

.input-field {
  @apply w-full px-3 py-2 text-sm border border-gray-200 rounded 
         focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent;
}

.stats-grid {
  @apply space-y-2;
}

.stat-item {
  @apply flex justify-between text-sm;
}

.stat-label {
  @apply text-gray-600;
}

.stat-value {
  @apply text-gray-900 font-medium;
}
</style>