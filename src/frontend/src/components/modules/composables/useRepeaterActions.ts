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
    const requestId = String(request.id)
    // 绑定保留硬约束：入参缺 manualPipeline 字段时从旧条目合并保留；
    // 显式解除绑定调用方会带 `manualPipeline: undefined` 自有属性（hasOwnProperty 为真）。
    let nextRequest = request
    if (!Object.prototype.hasOwnProperty.call(request, 'manualPipeline')) {
      const existing =
        (selectedRepeaterRequest.value && String(selectedRepeaterRequest.value.id) === requestId
          ? selectedRepeaterRequest.value
          : null) ?? originalRequests.value.find(item => String(item.id) === requestId)
      if (existing?.manualPipeline) {
        nextRequest = { ...request, manualPipeline: existing.manualPipeline }
      }
    }
    selectedRepeaterRequest.value = nextRequest

    originalRequests.value = originalRequests.value.map(item =>
      String(item.id) === requestId ? { ...item, ...nextRequest } : item
    )

    const historyId = selectedHistoryId.value
    if (historyId !== null) {
      replayHistory.value = replayHistory.value.map(item => {
        if (String(item.id) !== String(historyId)) return item
        const previousRequest = item.request || {}
        const previousOriginal = item.originalRequest
        return {
          ...item,
          request: { ...previousRequest, ...nextRequest },
          originalRequest: previousOriginal && String(previousOriginal.id) === requestId
            ? { ...previousOriginal, ...nextRequest }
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
