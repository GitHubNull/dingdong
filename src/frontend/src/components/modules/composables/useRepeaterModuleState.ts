import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { registerProjectFlush } from '@/stores/project'
import { consumeRepeaterRequests } from '@/stores/repeaterInbox'
import { mergeRepeaterTargets } from '@/utils/repeaterEntryId'

const SAVE_DEBOUNCE_MS = 1000

/**
 * 重放器模块的共享状态与持久化：
 * 状态存入当前工程 state/repeater.yaml，不再写 localStorage。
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

  let ready = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let unregisterFlush: (() => void) | null = null

  const snapshot = () => ({
    originalRequests: originalRequests.value,
    replayHistory: replayHistory.value,
    selectedOriginalId: selectedOriginalId.value,
    selectedHistoryId: selectedHistoryId.value,
    timestamp: Date.now()
  })

  const saveNow = async (): Promise<void> => {
    if (!ready) return
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    await ipcApiService.saveRepeaterState(snapshot())
  }

  const saveRepeaterData = () => {
    if (!ready) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void saveNow().catch((error) => {
        console.error('重放器模块 - 保存工程状态失败:', error)
      })
    }, SAVE_DEBOUNCE_MS)
  }

  const loadRepeaterData = async (): Promise<void> => {
    try {
      const stored = await ipcApiService.getRepeaterState()
      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return
      const data = stored as Record<string, unknown>
      const storedRequests = Array.isArray(data.originalRequests)
        ? (data.originalRequests as RequestItem[])
        : []
      // 历史状态可能因旧合并逻辑乱序：按条目创建时间归一排序（旧格式条目保持原相对顺序）
      originalRequests.value = mergeRepeaterTargets(originalRequests.value, storedRequests)
      replayHistory.value = Array.isArray(data.replayHistory) ? data.replayHistory : []
      // 仅当尚无选中（未被自动跳转定位抢先）时恢复持久化的选中，避免异步加载覆盖新选择
      if (selectedOriginalId.value === null) {
        selectedOriginalId.value =
          typeof data.selectedOriginalId === 'string' || typeof data.selectedOriginalId === 'number'
            ? data.selectedOriginalId
            : null
      }
      selectedHistoryId.value =
        typeof data.selectedHistoryId === 'string' || typeof data.selectedHistoryId === 'number'
          ? data.selectedHistoryId
          : null
      console.log('重放器模块 - 已恢复工程数据:', {
        originalRequests: originalRequests.value.length,
        replayHistory: replayHistory.value.length
      })
    } catch (error) {
      console.error('重放器模块 - 恢复工程数据失败:', error)
      throw error
    }
  }

  const syncReplayHistoryFromBackend = async () => {
    try {
      const backendHistory = await ipcApiService.getReplayHistory({
        project_id: 1,
        limit: 1000
      })

      if (backendHistory && backendHistory.length > 0) {
        const localBackendIds = new Set(replayHistory.value.map((item) => item.backendId).filter(Boolean))
        const localIds = new Set(replayHistory.value.map((item) => item.id))

        const seqByBackendId = new Map<number, number>()
        backendHistory.forEach((item: any) => {
          if (item?.id != null && typeof item.seq === 'number') seqByBackendId.set(item.id, item.seq)
        })
        let backfilled = false
        replayHistory.value.forEach((item: any) => {
          if (item?.seq == null && item?.backendId != null) {
            const seq = seqByBackendId.get(item.backendId)
            if (seq != null) {
              item.seq = seq
              backfilled = true
            }
          }
        })

        const newHistoryItems = backendHistory
          .filter((item) => !localBackendIds.has(item.id) && !localIds.has(item.id))
          .map((item) => ({
            ...item,
            id: item.id.toString(),
            backendId: item.id
          }))

        if (newHistoryItems.length > 0) {
          replayHistory.value = [...newHistoryItems, ...replayHistory.value]
          saveRepeaterData()
        } else if (backfilled) {
          saveRepeaterData()
        }
      }
    } catch (error) {
      console.warn('重放器模块 - 同步后端历史失败:', error)
    }
  }

  /** 消费 inbox 并追加到重放目标（按条目创建时间归一排序、按 id 去重）。 */
  const drainReceivedRequests = () => {
    const pending = consumeRepeaterRequests()
    if (!pending.length) return
    const merged = mergeRepeaterTargets(originalRequests.value, pending)
    if (merged === originalRequests.value) return
    originalRequests.value = merged
    saveRepeaterData()
  }

  onMounted(async () => {
    let loadFailed = false
    try {
      await loadRepeaterData()
    } catch {
      loadFailed = true
    }
    if (!loadFailed) {
      ready = true
      await syncReplayHistoryFromBackend()
      saveRepeaterData()
      // 数据变更（含 push/unshift/splice）才走深度监听；选中项是原始值，浅监听即可，
      // 避免每次点选都深度遍历整个重放状态（可能含数 MB 正文）。
      watch([originalRequests, replayHistory], () => saveRepeaterData(), { deep: true })
      watch([selectedOriginalId, selectedHistoryId], () => saveRepeaterData())
    }
    // 持久化状态先恢复；inbox 中待合并条目（模块未挂载期间或加载期间发来的）随后按发送顺序追加
    drainReceivedRequests()
    watch(getReceivedRequests, () => drainReceivedRequests())
    unregisterFlush = registerProjectFlush(saveNow)
  })

  onBeforeUnmount(() => {
    void saveNow().catch(() => undefined)
    unregisterFlush?.()
    unregisterFlush = null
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
