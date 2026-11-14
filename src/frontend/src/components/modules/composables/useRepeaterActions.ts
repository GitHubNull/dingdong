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

/** 重放器工具栏动作：选择删除、重放、复制与过滤回调。 */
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

  const handleReplayRequest = async (request: RequestItem) => {
    console.log('重放器模块 - 重放请求:', request)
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

  const replayRequest = () => {
    if (selectedRepeaterRequest.value) {
      handleReplayRequest(selectedRepeaterRequest.value)
    }
  }

  const formatRequestForCopy = (request: RequestItem): string => {
    let result = `${request.method} ${request.path} HTTP/1.1\n`
    result += `Host: ${request.host}\n`

    if (request.headers && typeof request.headers === 'object') {
      for (const [key, value] of Object.entries(request.headers)) {
        if (key.toLowerCase() !== 'host') {
          result += `${key}: ${value}\n`
        }
      }
    }

    if (request.requestBody) {
      result += `\n${request.requestBody}`
    }

    return result
  }

  const copyRequest = async () => {
    if (!selectedRepeaterRequest.value) return

    try {
      const requestText = formatRequestForCopy(selectedRepeaterRequest.value)
      await navigator.clipboard.writeText(requestText)
      console.log('请求已复制到剪贴板')
    } catch (error) {
      console.error('复制请求失败:', error)
    }
  }

  return {
    deleteSelectedOriginal,
    handleReplayRequest,
    handleUpdateRequest,
    replayRequest,
    copyRequest
  }
}
