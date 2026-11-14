import type { Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import {
  getReplayOriginalRequestId,
  normalizeReplayHistoryItem
} from '@/components/repeater/composables/replayHistoryUtils'

interface UseRepeaterSelectionOptions {
  originalRequests: Ref<RequestItem[]>
  selectedOriginalId: Ref<string | number | null>
  selectedHistoryId: Ref<string | number | null>
  selectedRepeaterRequest: Ref<RequestItem | null>
  selectedRepeaterResponse: Ref<any | null>
  selectionVersion: Ref<number>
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
    selectionVersion,
    saveRepeaterData
  } = options

  const handleSelectOriginal = (request: RequestItem) => {
    selectedOriginalId.value = request.id
    selectedHistoryId.value = null
    selectionVersion.value += 1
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

  const normalizeHistoryRequest = (item: any): RequestItem => {
    const base = item.request || item.originalRequest || item
    const originalId = getReplayOriginalRequestId(item)
    const original = originalRequests.value.find(request =>
      String(request.id) === originalId || String(request.id) === String(base?.id)
    )
    const normalizedItem = normalizeReplayHistoryItem(item)
    const definedBase = Object.fromEntries(
      Object.entries(base || {}).filter(([, value]) => value !== undefined && value !== null)
    ) as Partial<RequestItem>
    const merged = {
      ...(original || {}),
      ...definedBase
    } as RequestItem

    const url = String(merged.url || normalizedItem.url || '')
    const host = merged.host || normalizedItem.host || original?.host || ''
    const path = merged.path && !/^https?:\/\//i.test(merged.path)
      ? merged.path
      : normalizedItem.path || original?.path || ''
    const scheme = merged.isTLS || /^https:/i.test(url) ? 'https' : 'http'
    const fullUrl = url || (host ? `${scheme}://${host}${path}` : path)

    return {
      ...merged,
      id: String(merged.id ?? originalId ?? item.id ?? ''),
      host,
      path,
      url: fullUrl,
      requestBody: merged.requestBody || String(base?.body ?? ''),
      requestBodyBase64: merged.requestBodyBase64 ?? original?.requestBodyBase64
    }
  }

  const handleSelectHistory = (item: any) => {
    selectedHistoryId.value = item.id
    selectionVersion.value += 1
    selectedRepeaterRequest.value = normalizeHistoryRequest(item)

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
