/**
 * 会话替换的报文互转：RequestItem ↔ session_apply_to_request 的 requestData。
 * 替换只改请求头与正文，请求行（method/url/host/path）保持不变。
 */

import type { RequestItem } from '@/services/api'
import { base64ToBytes, bytesToBase64 } from '@/utils/encoding'
import { newRepeaterEntryId } from '@/utils/repeaterEntryId'
import { buildMessageBytes, bytesToBodyString } from '../repeater/composables/messageBytes'

function headerValue(headers: Record<string, string>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? entry[1] : ''
}

/** 构造后端所需形状：headers map + body_base64（正文以字节为准，二进制安全）。 */
export function requestDataOf(message: RequestItem): Record<string, unknown> {
  const { bytes, bodyOffset } = buildMessageBytes(message, 'request')
  const body = bytes.subarray(bodyOffset)
  return {
    method: message.method,
    url: message.url,
    headers: message.headers ?? {},
    body_base64: bytesToBase64(body)
  }
}

/** 把替换结果并回消息：头/体/Content-Length 更新，其余字段沿用原请求。 */
export function mergeAppliedRequest(
  message: RequestItem,
  applied: Record<string, unknown>
): RequestItem | null {
  const rawHeaders = applied.headers
  if (!rawHeaders || typeof rawHeaders !== 'object') return null
  const headers = { ...(rawHeaders as Record<string, string>) }
  const bodyBase64 = typeof applied.body_base64 === 'string' ? applied.body_base64 : ''
  const body = bodyBase64 ? base64ToBytes(bodyBase64) : new Uint8Array()
  if (!body) return null

  // 正文变化后按字节数更新既有 Content-Length（保留原键名大小写；不新增头）
  const lengthKey = Object.keys(headers).find((key) => key.toLowerCase() === 'content-length')
  if (lengthKey) headers[lengthKey] = String(body.length)

  return {
    ...message,
    headers,
    requestBody: bytesToBodyString(body, headerValue(headers, 'content-type')),
    requestBodyBase64: bytesToBase64(body),
    isModified: true
  }
}

/** 替换后的请求作为新条目发送到重放器时使用的新 ID（发送链路会再换发一次，双保险）。 */
export function sessionReplacedRequestId(): string {
  return newRepeaterEntryId('session')
}
