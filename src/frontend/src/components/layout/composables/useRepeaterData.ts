import { ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import type { RepeaterData } from '../types'

const REPEATER_STORAGE_KEY = 'dingdong_repeater_data'

export function useRepeaterData() {
  // 重放器相关数据
  const originalRequests = ref<RequestItem[]>([])
  const replayHistory = ref<any[]>([])
  const selectedOriginalId = ref<string | number | null>(null)
  const selectedHistoryId = ref<string | number | null>(null)
  const selectedRepeaterRequest = ref<RequestItem | null>(null)
  const selectedRepeaterResponse = ref<any | null>(null)
  const editableRequest = ref('')
  const responseContent = ref('')

  // 保存重放器数据
  const saveRepeaterData = () => {
    const data: RepeaterData = {
      originalRequests: originalRequests.value,
      replayHistory: replayHistory.value,
      selectedOriginalId: selectedOriginalId.value,
      selectedHistoryId: selectedHistoryId.value,
      timestamp: Date.now()
    }
    localStorage.setItem(REPEATER_STORAGE_KEY, JSON.stringify(data))
  }

  // 加载重放器数据
  const loadRepeaterData = () => {
    try {
      const stored = localStorage.getItem(REPEATER_STORAGE_KEY)
      if (stored) {
        const data = JSON.parse(stored)
        originalRequests.value = data.originalRequests || []
        
        // 处理重放历史数据，确保响应体格式正确
        const processedHistory = (data.replayHistory || []).map((item: any) => {
          if (item.response && item.response.body) {
            console.log('加载历史记录响应体:', {
              id: item.id,
              hasResponse: !!item.response,
              bodyType: typeof item.response.body,
              bodyLength: item.response.body ? item.response.body.length : 0,
              statusCode: item.response.statusCode,
              hasHeaders: !!item.response.headers
            })
          }
          return item
        })
        
        replayHistory.value = processedHistory
        selectedOriginalId.value = data.selectedOriginalId || null
        selectedHistoryId.value = data.selectedHistoryId || null
        console.log('已从本地存储恢复重放器数据:', {
          originalRequests: data.originalRequests?.length || 0,
          replayHistory: processedHistory.length
        })
      }
    } catch (error) {
      console.error('恢复重放器数据失败:', error)
    }
  }

  // 从后端同步重放历史数据
  const syncReplayHistoryFromBackend = async () => {
    try {
      console.log('开始从后端同步重放历史数据...')
      
      // 调用API获取重放历史
      const backendHistory = await apiService.getReplayHistory({ 
        project_id: 1,
        limit: 1000  // 获取最近1000条记录
      })
      
      if (backendHistory && backendHistory.length > 0) {
        console.log('从后端获取到重放历史:', backendHistory.length, '条记录')
        
        // 合并本地和后端数据，去重
        const localBackendIds = new Set(replayHistory.value.map(item => item.backendId).filter(Boolean))
        const localIds = new Set(replayHistory.value.map(item => item.id))
        
        const newHistoryItems = backendHistory.filter(item => {
          if (localBackendIds.has(item.id)) {
            return false
          }
          if (localIds.has(item.id)) {
            return false
          }
          return true
        }).map(item => ({
          ...item,
          id: item.id.toString(),
          backendId: item.id,
        }))
        
        if (newHistoryItems.length > 0) {
          console.log('发现新的重放历史记录:', newHistoryItems.length, '条')
          replayHistory.value = [...newHistoryItems, ...replayHistory.value]
          saveRepeaterData()
        } else {
          console.log('没有发现新的重放历史记录')
        }
      } else {
        console.log('后端没有重放历史数据')
      }
    } catch (error) {
      console.warn('从后端同步重放历史失败:', error)
    }
  }

  // 格式化请求数据用于编辑器
  const formatRequestForEditor = (request: RequestItem): string => {
    const lines = []
    const url = new URL(request.url)
    
    lines.push(`${request.method} ${url.pathname}${url.search} HTTP/1.1`)
    lines.push(`Host: ${url.host}`)
    
    if (request.headers) {
      for (const [key, value] of Object.entries(request.headers)) {
        if (key.toLowerCase() !== 'host') {
          lines.push(`${key}: ${value}`)
        }
      }
    }
    
    lines.push('')
    
    if (request.body) {
      if (typeof request.body === 'object') {
        lines.push(JSON.stringify(request.body, null, 2))
      } else {
        lines.push(request.body)
      }
    }
    
    return lines.join('\n')
  }

  return {
    originalRequests,
    replayHistory,
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    editableRequest,
    responseContent,
    saveRepeaterData,
    loadRepeaterData,
    syncReplayHistoryFromBackend,
    formatRequestForEditor
  }
}