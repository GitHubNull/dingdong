import type { RequestItem } from '@/services/api'
import { decodeResponseBody } from '@/utils/encoding'

/** 拦截队列条目（useInterceptQueue 的 InterceptedRequest 结构子集）。 */
export interface InterceptEntryLike {
  id: string
  method: string
  url: string
  headers: Record<string, string>
  body?: string
  requestBody?: string
  kind?: string
  statusCode?: number
  responseStatus?: string
  responseHeaders?: Record<string, string>
  responseBody?: string
  responseContentType?: string
  bodyDecoded?: boolean
  decodedBodyBase64?: string
  timestamp?: Date
}

export interface ModifiedRequestPayload {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string
  bodyBase64?: string
  content_type?: string
}

export interface ModifiedResponsePayload {
  statusCode?: number
  status?: string
  headers?: Record<string, string>
  body?: string
}

const headerValue = (headers: Record<string, string>, name: string): string => {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? String(entry[1]) : ''
}

/** url 拆 host/path（path 含 query）；解析失败退化为整串作 host。 */
const splitUrl = (url: string): { host: string; path: string; isTLS: boolean; targetPort: number } => {
  try {
    const parsed = new URL(url)
    const isTLS = parsed.protocol === 'https:'
    return {
      host: parsed.hostname,
      path: `${parsed.pathname}${parsed.search}`,
      isTLS,
      targetPort: parsed.port ? Number(parsed.port) : (isTLS ? 443 : 80)
    }
  } catch {
    return { host: url, path: '/', isTLS: false, targetPort: 80 }
  }
}

const baseItem = (entry: InterceptEntryLike): RequestItem => {
  const { host, path, isTLS, targetPort } = splitUrl(entry.url)
  return {
    id: entry.id,
    dataSequence: 0,
    method: entry.method,
    host,
    targetPort,
    url: entry.url,
    path,
    statusCode: 0,
    dateTime: entry.timestamp ?? new Date(),
    responseLength: 0,
    contentType: '',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS,
    timestamp: entry.timestamp ?? new Date(),
    duration: 0
  }
}

/** HTTP 请求条目 → 可编辑 RequestItem（复用重放器报文编辑器）。 */
export function toRequestItem(entry: InterceptEntryLike): RequestItem {
  const headers = { ...(entry.headers || {}) }
  const contentType = headerValue(headers, 'content-type')
  const body = entry.bodyDecoded && entry.decodedBodyBase64
    ? decodeResponseBody(entry.decodedBodyBase64, contentType)
    : String(entry.requestBody ?? entry.body ?? '')
  return {
    ...baseItem(entry),
    headers,
    contentType,
    requestBody: body,
    bodyDecoded: entry.bodyDecoded
  }
}

/** 响应条目 → 可编辑 RequestItem（响应字段填 response*）。 */
export function toResponseItem(entry: InterceptEntryLike): RequestItem {
  const responseHeaders = { ...(entry.responseHeaders || {}) }
  const contentType = entry.responseContentType || headerValue(responseHeaders, 'content-type')
  return {
    ...baseItem(entry),
    statusCode: entry.statusCode ?? 0,
    responseHeaders,
    responseBody: String(entry.responseBody ?? ''),
    contentType,
    hasResponse: true
  }
}

/** parseMessageBytes 产物 → modified_request 提交体（bodyBase64 恒给，后端优先走 base64 分支）。 */
export function buildModifiedRequest(parsed: RequestItem): ModifiedRequestPayload {
  return {
    method: parsed.method,
    url: parsed.url,
    headers: { ...(parsed.headers || {}) },
    body: String(parsed.requestBody ?? ''),
    bodyBase64: parsed.requestBodyBase64 ?? '',
    content_type: headerValue(parsed.headers || {}, 'content-type') || undefined
  }
}

/** parseMessageBytes 产物 → modified_response 提交体。 */
export function buildModifiedResponse(parsed: RequestItem): ModifiedResponsePayload {
  return {
    statusCode: parsed.statusCode,
    headers: { ...(parsed.responseHeaders || {}) },
    body: String(parsed.responseBody ?? '')
  }
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index])
}
