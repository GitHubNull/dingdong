import type { RequestItem } from '@/services/api'
import { convertToRequestItem } from '@/services/api/requestItemMapper'
import { decodeResponseBody } from '@/utils/encoding'

export function createCapturedRequest(payload: any): RequestItem | null {
  const request = payload?.request ?? payload
  if (!request?.id) return null
  return convertToRequestItem(payload)
}

/**
 * 把 response:captured 事件负载合并进已有请求项。
 */
export function applyResponseUpdate(current: RequestItem, response: any): RequestItem {
  const responseHeaders = response.headers || current.responseHeaders
  const contentType = response.content_type || response.contentType || current.contentType
  return {
    ...current,
    statusCode: response.status_code ?? response.statusCode ?? current.statusCode,
    duration: response.duration ?? current.duration,
    responseLength: response.size ?? response.response_length ?? current.responseLength,
    responseSize: response.size ?? response.response_length ?? current.responseSize,
    responseHeaders,
    contentType,
    hasResponse: true,
    responseBody: response.body
      ? (typeof response.body === 'string' ? decodeResponseBody(response.body, contentType) : response.body)
      : current.responseBody
  }
}
