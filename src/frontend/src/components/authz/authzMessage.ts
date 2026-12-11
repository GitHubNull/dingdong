/**
 * 权限测试报文转换：目标/结果详情 ↔ RequestItem（HttpMessageViewer 模型）。
 * 目标 headers 存 JSON 字符串，基线响应头存 "Name: value" 行文本（与 sendToAuthz 一致）。
 */

import type { RequestItem } from '@/services/api'
import type {
  AuthzResultDetail,
  AuthzResultListItem,
  AuthzTargetDetail,
  AuthzTargetInput
} from '@/services/api/authzTypes'
import { base64ToBytes } from '@/utils/encoding'
import { bytesToBodyString } from '@/components/repeater/composables/messageBytes'

export interface UrlParts {
  protocol: string
  domain: string
  path: string
  port: number
  isTLS: boolean
}

export function splitUrl(url: string): UrlParts {
  try {
    const parsed = new URL(url)
    const isTLS = parsed.protocol === 'https:'
    return {
      protocol: parsed.protocol.replace(':', ''),
      domain: parsed.hostname,
      path: `${parsed.pathname || '/'}${parsed.search}`,
      port: parsed.port ? Number(parsed.port) : isTLS ? 443 : 80,
      isTLS
    }
  } catch {
    return { protocol: 'http', domain: '', path: '/', port: 80, isTLS: false }
  }
}

function parseHeadersJson(json: string): Record<string, string> {
  try {
    const value = JSON.parse(json || '{}') as Record<string, unknown>
    const headers: Record<string, string> = {}
    for (const [name, headerValue] of Object.entries(value)) {
      headers[name] = String(headerValue)
    }
    return headers
  } catch {
    return {}
  }
}

function parseHeaderLines(lines: string | null): Record<string, string> {
  const headers: Record<string, string> = {}
  if (!lines) return headers
  for (const line of lines.split('\n')) {
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    headers[line.slice(0, separator).trim()] = line.slice(separator + 1).trim()
  }
  return headers
}

function contentTypeOf(headers: Record<string, string>): string {
  const entry = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type')
  return entry ? entry[1] : ''
}

/** base64 → 展示文本（与重放器一致：二进制内容类型保留 base64 串）。 */
function bodyText(base64: string, contentType: string): string | undefined {
  if (!base64) return undefined
  const bytes = base64ToBytes(base64)
  if (!bytes) return undefined
  return bytesToBodyString(bytes, contentType)
}

function baseRequest(parts: UrlParts): RequestItem {
  return {
    id: 0,
    dataSequence: 0,
    method: 'GET',
    host: parts.domain,
    targetPort: parts.port,
    url: '',
    path: parts.path,
    statusCode: 0,
    dateTime: new Date(),
    responseLength: 0,
    contentType: '',
    hasParams: parts.path.includes('?'),
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS: parts.isTLS,
    timestamp: new Date(),
    duration: 0
  }
}

/** 目标详情 → 请求编辑器模型。 */
export function targetDetailToRequest(detail: AuthzTargetDetail): RequestItem {
  const parts = splitUrl(detail.url)
  const headers = parseHeadersJson(detail.headers)
  const contentType = detail.contentType ?? contentTypeOf(headers)
  return {
    ...baseRequest(parts),
    id: detail.id,
    method: detail.method || 'GET',
    url: detail.url,
    headers,
    contentType,
    requestBody: bodyText(detail.bodyBase64, contentType),
    requestBodyBase64: detail.bodyBase64 || undefined,
    hasBodyParams: Boolean(detail.bodyBase64)
  }
}

/** 目标详情 → 基线响应查看器模型；无基线时返回 null。 */
export function targetDetailToBaselineResponse(detail: AuthzTargetDetail): RequestItem | null {
  if (detail.baselineStatus === null && detail.baselineBodyBase64 === null) return null
  const parts = splitUrl(detail.url)
  const responseHeaders = parseHeaderLines(detail.baselineHeaders)
  const contentType = contentTypeOf(responseHeaders)
  const base64 = detail.baselineBodyBase64 ?? ''
  return {
    ...baseRequest(parts),
    statusCode: detail.baselineStatus ?? 0,
    hasResponse: true,
    responseHeaders,
    responseBody: bodyText(base64, contentType),
    responseBodyBase64: detail.baselineBodyBase64 ?? undefined,
    responseLength: base64 ? Math.floor((base64.length * 3) / 4) : 0,
    contentType
  }
}

/** 结果详情 → 请求/响应查看器模型对。 */
export function resultDetailToMessages(detail: AuthzResultDetail): {
  request: RequestItem
  response: RequestItem | null
} {
  const requestHeaders = parseHeaderLines(detail.requestHeaders)
  const fullParts = splitUrl(detail.url)
  const requestContentType = contentTypeOf(requestHeaders)
  const request: RequestItem = {
    ...baseRequest(fullParts),
    id: detail.id,
    method: detail.method || 'GET',
    url: detail.url,
    headers: requestHeaders,
    requestBody: bodyText(detail.requestBodyBase64, requestContentType),
    requestBodyBase64: detail.requestBodyBase64 || undefined,
    contentType: requestContentType,
    hasBodyParams: Boolean(detail.requestBodyBase64)
  }
  if (!detail.responseHeaders && !detail.responseBodyBase64) {
    return { request, response: null }
  }
  const responseHeaders = parseHeaderLines(detail.responseHeaders)
  const responseContentType = contentTypeOf(responseHeaders)
  const response: RequestItem = {
    ...baseRequest(fullParts),
    statusCode: detail.statusCode,
    hasResponse: true,
    responseHeaders,
    responseBody: bodyText(detail.responseBodyBase64, responseContentType),
    responseBodyBase64: detail.responseBodyBase64 || undefined,
    responseLength: detail.responseLen,
    duration: detail.durationMs,
    contentType: responseContentType
  }
  return { request, response }
}

/** 越权记录按目标独立编号：同一 targetId 按结果 id 升序从 1 递增，不随搜索过滤变化。 */
export function buildTargetSeqMap(rows: readonly AuthzResultListItem[]): Map<number, number> {
  const groups = new Map<number, number[]>()
  for (const row of rows) {
    const list = groups.get(row.targetId)
    if (list) list.push(row.id)
    else groups.set(row.targetId, [row.id])
  }
  const result = new Map<number, number>()
  for (const ids of groups.values()) {
    ids.sort((a, b) => a - b)
    ids.forEach((id, index) => result.set(id, index + 1))
  }
  return result
}

/** 后端 UTC 时间串（秒级或毫秒级）→ 本地 YYYY-MM-DD HH:mm:ss.SSS。 */
export function formatLocalDateTimeMs(value: string): string {
  if (!value) return '-'
  const trimmed = value.trim()
  const normalized = trimmed.includes('T') ? trimmed : `${trimmed.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n: number, width = 2) => String(n).padStart(width, '0')
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const timePart = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  return `${datePart} ${timePart}`
}

/** 新建请求空白模板。 */
export function blankRequest(): RequestItem {
  const parts = splitUrl('http://host/')
  return {
    ...baseRequest(parts),
    url: 'http://host/',
    headers: { Host: 'host' }
  }
}

/** 编辑器当前内容 → 保存目标输入；baseline 透传自原目标详情。 */
export function requestToTargetInput(
  item: RequestItem,
  previous: AuthzTargetDetail | null
): AuthzTargetInput {
  const headers = item.headers ?? {}
  return {
    id: previous?.id,
    method: item.method || 'GET',
    url: item.url,
    headers: JSON.stringify(headers),
    bodyBase64: item.requestBodyBase64 ?? '',
    contentType: contentTypeOf(headers) || null,
    baselineStatus: previous?.baselineStatus ?? null,
    baselineHeaders: previous?.baselineHeaders ?? null,
    baselineBodyBase64: previous?.baselineBodyBase64 ?? null
  }
}
