import type { Ref } from 'vue'
import type { RequestItem } from '@/services/api'

interface UseRepeaterActionsOptions {
  selectedOriginalId: Ref<string | number | null>
  selectedRepeaterRequest: Ref<RequestItem | null>
  handleDeleteOriginalRequests: (requestIds: (string | number)[]) => void
}

/** 重放器工具栏动作：选择删除、重放、复制与过滤回调。 */
export function useRepeaterActions(options: UseRepeaterActionsOptions) {
  const { selectedOriginalId, selectedRepeaterRequest, handleDeleteOriginalRequests } = options

  const deleteSelectedOriginal = () => {
    if (selectedOriginalId.value) {
      handleDeleteOriginalRequests([selectedOriginalId.value])
    }
  }

  const handleOriginalFilter = (filter: any) => {
    console.log('重放器模块 - 原始请求过滤:', filter)
  }

  const handleReplayAgain = async (item: any) => {
    // 重新重放历史记录中的请求
    console.log('重放器模块 - 重新重放:', item)
    // 这里可以复用现有的重放逻辑
  }

  const handleReplayRequest = async (request: RequestItem) => {
    console.log('重放器模块 - 重放请求:', request)
  }

  const handleUpdateRequest = (request: RequestItem) => {
    selectedRepeaterRequest.value = request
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
    handleOriginalFilter,
    handleReplayAgain,
    handleReplayRequest,
    handleUpdateRequest,
    replayRequest,
    copyRequest
  }
}
