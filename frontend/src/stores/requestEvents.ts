import type { RequestItem } from '@/services/api'
import { decodeResponseBody } from '@/utils/encoding'

/**
 * 把后端 request:captured 事件负载转换为列表项。
 * 无 id 的负载返回 null，调用方直接忽略。
 */
export function createCapturedRequest(payload: any): RequestItem | null {
  const request = payload?.request ?? payload
  if (!request?.id) return null

  const timestamp = new Date(request.timestamp || Date.now())
  return {
    id: String(request.id),
    sequence_number: request.sequence_number ?? 0,
    dataSequence: request.data_sequence ?? request.sequence_number ?? 0,
    method: request.method || 'GET',
    host: request.host || '',
    targetPort: request.port || 80,
    url: request.url || request.path || '',
    path: request.path || request.url || '',
    statusCode: request.status_code ?? 0,
    dateTime: timestamp,
    responseLength: request.response_length ?? 0,
    contentType: request.content_type || 'unknown',
    hasParams: !!request.has_params,
    isModified: !!request.is_modified,
    isTLS: !!request.is_tls,
    timestamp,
    duration: 0,
    headers: request.headers || {},
    requestBody: '',
    responseBody: '',
    color: request.color || '',
    note: request.note || ''
  }
}

/**
 * 把 response:captured 事件负载合并进已有请求项。
 */
export function applyResponseUpdate(current: RequestItem, response: any): RequestItem {
  return {
    ...current,
    statusCode: response.status_code || response.statusCode || 0,
    duration: response.duration || 0,
    responseLength: response.size ?? response.response_length ?? current.responseLength,
    responseHeaders: response.headers || current.responseHeaders,
    responseBody: response.body
      ? (typeof response.body === 'string' ? decodeResponseBody(response.body, response.content_type || '') : response.body)
      : current.responseBody
  }
}
