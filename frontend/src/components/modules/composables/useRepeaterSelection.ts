import type { Ref } from 'vue'
import type { RequestItem } from '@/services/api'

interface UseRepeaterSelectionOptions {
  originalRequests: Ref<RequestItem[]>
  selectedOriginalId: Ref<string | number | null>
  selectedHistoryId: Ref<string | number | null>
  selectedRepeaterRequest: Ref<RequestItem | null>
  selectedRepeaterResponse: Ref<any | null>
  saveRepeaterData: () => void
}

const isLikelyBase64 = (str: string) => {
  if (str.length % 4 !== 0) return false
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return false
  if (str.includes('<') || str.includes('{') || str.includes('http')) return false
  return true
}

/**
 * 原始请求/重放历史的选择与响应体解码。
 * 解码启发式规则与原实现一致（仅在疑似 base64 时 atob）。
 */
export function useRepeaterSelection(options: UseRepeaterSelectionOptions) {
  const {
    originalRequests,
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    saveRepeaterData
  } = options

  const handleSelectOriginal = (request: RequestItem) => {
    selectedOriginalId.value = request.id
    selectedRepeaterRequest.value = request

    // 处理原始请求的响应数据
    if (request.responseBody || request.statusCode) {
      let decodedResponseBody = request.responseBody
      if (request.responseBody && typeof request.responseBody === 'string') {
        try {
          if (isLikelyBase64(request.responseBody)) {
            decodedResponseBody = atob(request.responseBody)
          }
        } catch (error) {
          console.warn('重放器模块 - base64解码失败:', error)
        }
      }

      selectedRepeaterResponse.value = {
        statusCode: request.statusCode,
        responseHeaders: request.responseHeaders,
        responseBody: decodedResponseBody,
        headers: request.responseHeaders,
        body: decodedResponseBody
      }
    } else {
      selectedRepeaterResponse.value = null
    }
  }

  const handleSelectHistory = (item: any) => {
    selectedHistoryId.value = item.id
    selectedRepeaterRequest.value = item.request || item

    if (item.response) {
      let decodedResponseBody = item.response.body
      if (item.response.body && typeof item.response.body === 'string') {
        try {
          if (isLikelyBase64(item.response.body)) {
            decodedResponseBody = atob(item.response.body)
          }
        } catch (error) {
          console.warn('重放器模块 - base64解码失败:', error)
        }
      }

      selectedRepeaterResponse.value = {
        statusCode: item.response.statusCode,
        responseHeaders: item.response.headers,
        responseBody: decodedResponseBody,
        headers: item.response.headers,
        body: decodedResponseBody
      }
    } else {
      selectedRepeaterResponse.value = null
    }
  }

  const handleDeleteOriginalRequests = (requestIds: (string | number)[]) => {
    const ids = new Set(requestIds.map(String))
    originalRequests.value = originalRequests.value.filter(
      request => !ids.has(String(request.id))
    )

    if (selectedOriginalId.value !== null && ids.has(String(selectedOriginalId.value))) {
      selectedOriginalId.value = null
      selectedRepeaterRequest.value = null
      selectedRepeaterResponse.value = null
    }

    saveRepeaterData()
  }

  return {
    handleSelectOriginal,
    handleSelectHistory,
    handleDeleteOriginalRequests
  }
}
