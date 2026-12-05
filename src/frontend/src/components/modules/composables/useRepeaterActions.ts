import type { Ref } from 'vue'
import type { RequestItem } from '@/services/api'

interface UseRepeaterActionsOptions {
  selectedOriginalId: Ref<string | number | null>
  selectedHistoryId: Ref<string | number | null>
  selectedRepeaterRequest: Ref<RequestItem | null>
  originalRequests: Ref<RequestItem[]>
  replayHistory: Ref<any[]>
  saveRepeaterData: () => void
  handleDeleteOriginalRequests: (requestIds: (string | number)[]) => void
}

/** 重放器面板动作：选择删除与编辑同步。 */
export function useRepeaterActions(options: UseRepeaterActionsOptions) {
  const {
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    originalRequests,
    replayHistory,
    saveRepeaterData,
    handleDeleteOriginalRequests
  } = options

  const deleteSelectedOriginal = () => {
    if (selectedOriginalId.value) {
      handleDeleteOriginalRequests([selectedOriginalId.value])
    }
  }

  const handleUpdateRequest = (request: RequestItem) => {
    selectedRepeaterRequest.value = request

    const requestId = String(request.id)
    originalRequests.value = originalRequests.value.map(item =>
      String(item.id) === requestId ? { ...item, ...request } : item
    )

    const historyId = selectedHistoryId.value
    if (historyId !== null) {
      replayHistory.value = replayHistory.value.map(item => {
        if (String(item.id) !== String(historyId)) return item
        const previousRequest = item.request || {}
        const previousOriginal = item.originalRequest
        return {
          ...item,
          request: { ...previousRequest, ...request },
          originalRequest: previousOriginal && String(previousOriginal.id) === requestId
            ? { ...previousOriginal, ...request }
            : item.originalRequest
        }
      })
    }

    saveRepeaterData()
  }

  return {
    deleteSelectedOriginal,
    handleUpdateRequest
  }
}
