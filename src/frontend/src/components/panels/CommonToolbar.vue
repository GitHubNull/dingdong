<template>
  <div class="common-toolbar">
    <!-- 请求操作区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiListUnordered size="16" class="text-blue-600 mr-2" />
        <span class="font-medium">{{ t('common.legacy.requestActions') }}</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="refreshRequests">
          <RiRefreshLine size="16" class="mr-2" />
          {{ t('common.legacy.refreshList') }}
        </button>
        
        <button class="toolbar-btn" @click="clearAllRequests">
          <RiDeleteBinLine size="16" class="mr-2" />
          {{ t('common.legacy.clearRequests') }}
        </button>
        
        <button class="toolbar-btn" @click="exportRequests">
          <RiDownloadLine size="16" class="mr-2" />
          {{ t('common.legacy.exportRequests') }}
        </button>
        
        <button class="toolbar-btn" @click="importRequests">
          <RiUploadLine size="16" class="mr-2" />
          {{ t('common.legacy.importRequests') }}
        </button>
      </div>
    </div>

    <!-- 过滤器区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiFilterLine size="16" class="text-purple-600 mr-2" />
        <span class="font-medium">{{ t('common.legacy.filter') }}</span>
      </div>
      
      <div class="section-content">
        <div class="input-group">
          <label class="label">{{ t('common.legacy.urlKeyword') }}</label>
          <input 
            v-model="filters.urlKeyword" 
            type="text" 
            class="input-field"
            :placeholder="t('common.legacy.urlPlaceholder')"
            @input="applyFilters"
          />
        </div>
        
        <div class="input-group">
          <label class="label">{{ t('common.legacy.method') }}</label>
          <select v-model="filters.method" class="input-field" @change="applyFilters">
            <option value="">{{ t('common.legacy.all') }}</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
            <option value="PATCH">PATCH</option>
          </select>
        </div>
        
        <div class="input-group">
          <label class="label">{{ t('common.legacy.status') }}</label>
          <select v-model="filters.statusCode" class="input-field" @change="applyFilters">
            <option value="">{{ t('common.legacy.all') }}</option>
            <option value="2xx">{{ t('common.legacy.status2xx') }}</option>
            <option value="3xx">{{ t('common.legacy.status3xx') }}</option>
            <option value="4xx">{{ t('common.legacy.status4xx') }}</option>
            <option value="5xx">{{ t('common.legacy.status5xx') }}</option>
          </select>
        </div>
        
        <button class="toolbar-btn" @click="clearFilters">
          <RiCloseLine size="16" class="mr-2" />
          {{ t('common.legacy.clearFilter') }}
        </button>
      </div>
    </div>

    <!-- 工具区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiToolsLine size="16" class="text-yellow-600 mr-2" />
        <span class="font-medium">{{ t('common.legacy.tools') }}</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="openCertificateManager">
          <RiShieldCheckLine size="16" class="mr-2" />
          {{ t('common.legacy.certMgmt') }}
        </button>
        
        <button class="toolbar-btn" @click="openLogViewer">
          <RiFileTextLine size="16" class="mr-2" />
          {{ t('common.legacy.logViewer') }}
        </button>
        
        <button class="toolbar-btn" @click="openNetworkAnalyzer">
          <RiLineChartLine size="16" class="mr-2" />
          {{ t('common.legacy.networkAnalysis') }}
        </button>
        
        <button class="toolbar-btn" @click="openHelp">
          <RiQuestionLine size="16" class="mr-2" />
          {{ t('common.legacy.helpDocs') }}
        </button>
        
        <button class="toolbar-btn" @click="gotoIconTest">
          <RiPaletteLine size="16" class="mr-2" />
          {{ t('common.legacy.iconTest') }}
        </button>
      </div>
    </div>

    <!-- 统计信息 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiBarChartLine size="16" class="text-indigo-600 mr-2" />
        <span class="font-medium">{{ t('common.legacy.stats') }}</span>
      </div>
      
      <div class="section-content">
        <div class="stats-grid">
          <div class="stat-item">
            <span class="stat-label">{{ t('common.legacy.totalRequests') }}</span>
            <span class="stat-value">{{ stats.totalRequests }}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">{{ t('common.legacy.successRate') }}</span>
            <span class="stat-value">{{ stats.successRate }}%</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">{{ t('common.legacy.avgResponse') }}</span>
            <span class="stat-value">{{ stats.avgResponseTime }}ms</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">{{ t('common.legacy.dataTransfer') }}</span>
            <span class="stat-value">{{ formatBytes(stats.totalBytes) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ipcApiService } from '@/services/api/ipcApiService'
import { 
  RiListUnordered, RiRefreshLine, RiDeleteBinLine, RiDownloadLine, 
  RiUploadLine, RiFilterLine, RiCloseLine, RiToolsLine, 
  RiShieldCheckLine, RiFileTextLine, RiLineChartLine, 
  RiQuestionLine, RiPaletteLine, RiBarChartLine
} from '@remixicon/vue'

const { t } = useI18n()

// 路由
const router = useRouter()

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

// 请求操作方法
const refreshRequests = () => {
  console.log('刷新请求列表')
  updateStats()
  // 发射事件通知父组件刷新
  emitEvent('refresh-requests')
}

const clearAllRequests = async () => {
  if (!confirm(t('common.legacy.clearConfirm'))) return
  
  try {
    await ipcApiService.clearAllRequests()
    console.log('所有请求已清空')
    updateStats()
    emitEvent('clear-requests')
  } catch (error) {
    console.error('Clear requests failed:', error)
    alert(t('common.legacy.clearFailed') + (error as Error).message)
  }
}

const exportRequests = () => {
  console.log('Export requests')
  emitEvent('export-requests')
}

const importRequests = () => {
  console.log('Import requests')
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
  console.log('Open certificate manager')
  // Open certificate manager dialog here
}

const openLogViewer = () => {
  console.log('Open log viewer')
  // Open log viewer dialog here
}

const openNetworkAnalyzer = () => {
  console.log('Open network analysis')
  // Open network analysis dialog here
}

const openHelp = () => {
  console.log('Open help docs')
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

// 生命周期
onMounted(() => {
  // 初始化状态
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

<style scoped src="./CommonToolbar.styles.css"></style>