import type { RequestItem } from './apiTypes'
import { decodeResponseBody } from '../../utils/encoding'
import { sanitizeFileExtension } from '../../utils/fileExtension'

function parseHeaders(headers: any): Record<string, string> {
  if (!headers) return {}
  if (typeof headers === 'string') {
    try {
      return JSON.parse(headers)
    } catch {
      return {}
    }
  }
  if (typeof headers === 'object') {
    return headers
  }
  return {}
}

function headerValue(headers: Record<string, string>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? entry[1] : ''
}

export function convertToRequestItem(req: any): RequestItem {
  const base = req?.request ?? req ?? {}
  const response = req?.response ?? null
  const requestHeaders = parseHeaders(base.headers)
  const responseHeaders = parseHeaders(response?.headers ?? req?.response_headers)

  const statusCode = response?.status_code ?? base.status_code ?? req?.status_code ?? req?.statusCode ?? 0
  const responseLength = response?.size ?? base.response_length ?? req?.response_length ?? req?.response_size ?? req?.size ?? 0
  const duration = response?.duration ?? req?.duration ?? 0
  const contentType = response?.content_type || base.content_type || 'unknown'
  const timestampSource = base.timestamp || base.created_at || req?.timestamp || req?.created_at

  const requestContentType = base.content_type || headerValue(requestHeaders, 'content-type')
  const responseContentType = response?.content_type || headerValue(responseHeaders, 'content-type') || contentType
  const decodedRequestBody = typeof req?.decodedRequestBodyBase64 === 'string' ? req.decodedRequestBodyBase64 : undefined
  const decodedResponseBody = typeof req?.decodedResponseBodyBase64 === 'string' ? req.decodedResponseBodyBase64 : undefined
  const requestBodySource = decodedRequestBody ?? (base.body ? String(base.body) : '')
  const responseBodySource = decodedResponseBody ?? String(response?.body ?? req?.response_body ?? '')
  const requestBody = requestBodySource
    ? decodeResponseBody(requestBodySource, requestContentType)
    : ''
  const responseBody = responseBodySource
    ? decodeResponseBody(responseBodySource, responseContentType)
    : ''

  return {
    id: String(base.id ?? ''),
    sequence_number: base.sequence_number ?? 0,
    dataSequence: base.data_sequence ?? base.display_index ?? base.sequence_number ?? 0,
    method: base.method || 'GET',
    host: base.host || '',
    targetPort: base.port || 80,
    url: base.url || base.path || '',
    path: base.path || base.url || '',
    statusCode,
    dateTime: new Date(timestampSource || Date.now()),
    responseLength,
    contentType,
    hasParams: base.has_params ?? base.hasParams ?? (base.url || base.path || '').includes('?'),
    hasBodyParams: base.has_body_params ?? base.hasBodyParams ?? false,
    hasResponse: base.has_response ?? base.hasResponse ?? Boolean(response),
    isModified: base.is_modified || false,
    isTLS: base.is_tls || base.url?.startsWith('https://') || false,
    fileExtension: sanitizeFileExtension(base.file_extension ?? base.fileExtension ?? ''),
    listenPort: base.listen_port ?? base.listenPort ?? undefined,
    timestamp: new Date(timestampSource || Date.now()),
    duration,
    headers: requestHeaders,
    responseHeaders,
    requestBody,
    responseBody,
    color: base.color || '',
    note: base.note || '',
    userAgent: base.user_agent ?? base.userAgent ?? undefined,
    ipAddress: base.ip_address ?? base.ipAddress ?? undefined,
    responseSize: responseLength,
    requestBodyBase64: (decodedRequestBody ?? base.body) || undefined,
    responseBodyBase64: (decodedResponseBody ?? response?.body) || undefined,
    bodyDecoded: Boolean(decodedRequestBody || decodedResponseBody),
    decodedBy: req?.decodedBy ?? undefined,
    source: base.source ?? req?.source ?? 'proxy',
    loggerCaptured: base.logger_captured ?? base.loggerCaptured ?? false,
  }
}
