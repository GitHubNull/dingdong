import { onMounted, ref, watch } from 'vue'
import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

const REPEATER_STORAGE_KEY = 'dingdong_repeater_data'

/**
 * 重放器模块的共享状态与持久化：
 * 本地存储、后端历史同步、外部请求注入。
 */
export function useRepeaterModuleState(getReceivedRequests: () => RequestItem[] | undefined) {
  const originalRequests = ref<RequestItem[]>([])
  const replayHistory = ref<any[]>([])
  const selectedOriginalId = ref<string | number | null>(null)
  const selectedHistoryId = ref<string | number | null>(null)
  const selectedRepeaterRequest = ref<RequestItem | null>(null)
  const selectedRepeaterResponse = ref<any | null>(null)
  // 显式点选（原始/历史）时递增，用于内容面板区分“重新选择”与“编辑回写”
  const selectionVersion = ref(0)

  // 数据持久化方法
  const saveRepeaterData = () => {
    const data = {
      originalRequests: originalRequests.value,
      replayHistory: replayHistory.value,
      selectedOriginalId: selectedOriginalId.value,
      selectedHistoryId: selectedHistoryId.value,
      timestamp: Date.now()
    }
    localStorage.setItem(REPEATER_STORAGE_KEY, JSON.stringify(data))
  }

  const loadRepeaterData = () => {
    try {
      const stored = localStorage.getItem(REPEATER_STORAGE_KEY)
      if (stored) {
        const data = JSON.parse(stored)
        const storedRequests: RequestItem[] = data.originalRequests || []
        const currentIds = new Set(originalRequests.value.map(item => String(item.id)))
        originalRequests.value = [
          ...originalRequests.value,
          ...storedRequests.filter(item => !currentIds.has(String(item.id)))
        ]
        replayHistory.value = data.replayHistory || []
        selectedOriginalId.value = data.selectedOriginalId || null
        selectedHistoryId.value = data.selectedHistoryId || null
        console.log('重放器模块 - 已恢复数据:', {
          originalRequests: originalRequests.value.length,
          replayHistory: replayHistory.value.length
        })
      }
    } catch (error) {
      console.error('重放器模块 - 恢复数据失败:', error)
    }
  }

  // 从后端同步重放历史数据
  const syncReplayHistoryFromBackend = async () => {
    try {
      const backendHistory = await ipcApiService.getReplayHistory({
        project_id: 1,
        limit: 1000
      })

      if (backendHistory && backendHistory.length > 0) {
        // 合并本地和后端数据，去重
        const localBackendIds = new Set(replayHistory.value.map(item => item.backendId).filter(Boolean))
        const localIds = new Set(replayHistory.value.map(item => item.id))

        const newHistoryItems = backendHistory.filter(item => {
          return !localBackendIds.has(item.id) && !localIds.has(item.id)
        }).map(item => ({
          ...item,
          id: item.id.toString(),
          backendId: item.id,
        }))

        if (newHistoryItems.length > 0) {
          replayHistory.value = [...newHistoryItems, ...replayHistory.value]
          saveRepeaterData()
        }
      }
    } catch (error) {
      console.warn('重放器模块 - 同步后端历史失败:', error)
    }
  }

  // 监听接收到的请求
  watch(getReceivedRequests, (newRequests) => {
    if (newRequests && newRequests.length > 0) {
      newRequests.forEach(request => {
        const exists = originalRequests.value.find(r => String(r.id) === String(request.id))
        if (!exists) {
          originalRequests.value.push({ ...request })
        }
      })

      saveRepeaterData()
    }
  }, { deep: true, immediate: true })

  // 生命周期
  onMounted(async () => {
    console.log('重放器模块初始化')

    // 恢复数据
    loadRepeaterData()

    // 从后端同步历史数据
    await syncReplayHistoryFromBackend()

    // 监听数据变化，自动保存
    watch([originalRequests, replayHistory], () => {
      saveRepeaterData()
    }, { deep: true })
  })

  return {
    originalRequests,
    replayHistory,
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    selectionVersion,
    saveRepeaterData
  }
}
