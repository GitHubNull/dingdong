import type { RequestItem } from '../../../services/api'
import {
  base64ToBytes,
  bytesToBase64,
  decodeBytesWithCharset,
  extractCharset,
  isBinaryContentType,
  isValidUtf8Bytes,
  isUtf8Charset,
  withUtf8Charset
} from '../../../utils/encoding'
import { requestTarget } from '../../../utils/requestTarget'
import { formatHeaderLines, formatHeaderValue, requestHeaderLines } from '../../../utils/httpHeaders'
import { getStatusText } from './useMessageContent'

export type MessageType = 'request' | 'response'

export interface RawMessage {
  bytes: Uint8Array
  bodyOffset: number
}

function headerValue(headers: Record<string, string | string[]>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? formatHeaderValue(entry[1]) : ''
}

function messageHeaders(message: RequestItem, type: MessageType) {
  return type === 'request' ? (message.headers || {}) : (message.responseHeaders || {})
}

function messageBody(message: RequestItem, type: MessageType): string {
  const body = type === 'request' ? message.requestBody : message.responseBody
  return body ? String(body) : ''
}

function rawBodyBytes(message: RequestItem, type: MessageType): Uint8Array {
  const base64 = type === 'request' ? message.requestBodyBase64 : message.responseBodyBase64
  if (base64) {
    const decoded = base64ToBytes(base64)
    if (decoded) return decoded
  }
  return bodyStringToBytes(messageBody(message, type), messageContentType(message, type))
}

function messageContentType(message: RequestItem, type: MessageType): string {
  const contentType = headerValue(messageHeaders(message, type), 'content-type')
  return contentType || (type === 'response' ? message.contentType : '')
}

export function bodyStringToBytes(body: string, contentType: string): Uint8Array {
  if (!body) return new Uint8Array()
  if (isBinaryContentType(contentType)) {
    const decoded = base64ToBytes(body)
    if (decoded) return decoded
  }
  return new TextEncoder().encode(body)
}

export function bytesToBodyString(bytes: Uint8Array, contentType: string): string {
  if (isBinaryContentType(contentType)) return bytesToBase64(bytes)
  return decodeBytesWithCharset(bytes, contentType)
}

/** 编辑器文本（LF/CRLF 混合）→ 线缆字节：统一为 CRLF 行结束符。 */
export function textToMessageBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text.replace(/\r\n|\r|\n/g, '\r\n'))
}

export function buildMessageBytes(message: RequestItem | null, type: MessageType): RawMessage {
  if (!message) return { bytes: new Uint8Array(), bodyOffset: 0 }
  const headers = messageHeaders(message, type)
  const lines = type === 'request'
    ? [`${message.method} ${requestTarget(message)} HTTP/1.1`]
    : [`HTTP/1.1 ${message.statusCode} ${getStatusText(message.statusCode || 0)}`]
  lines.push(...(type === 'request' ? requestHeaderLines(message) : formatHeaderLines(headers)))
  const prefix = new TextEncoder().encode(`${lines.join('\r\n')}\r\n\r\n`)
  const body = rawBodyBytes(message, type)
  const bytes = new Uint8Array(prefix.length + body.length)
  bytes.set(prefix)
  bytes.set(body, prefix.length)
  return { bytes, bodyOffset: prefix.length }
}

function parseHeaders(lines: string[]): Record<string, string> | null {
  const headers: Record<string, string> = {}
  for (const line of lines) {
    const separator = line.indexOf(':')
    if (separator <= 0) return null
    headers[line.slice(0, separator).trim()] = line.slice(separator + 1).trim()
  }
  return headers
}

/** 编辑产物按 UTF-8 字节发送：非 UTF-8 charset（或未声明且字节非 UTF-8）时改写为 utf-8，避免乱码回环 */
function rewriteEditedCharset(headers: Record<string, string>, bodyBytes: Uint8Array): void {
  const key = Object.keys(headers).find(name => name.toLowerCase() === 'content-type')
  if (!key) return
  const contentType = headers[key]
  if (!contentType || isBinaryContentType(contentType)) return
  const declared = extractCharset(contentType)
  if (declared && !isUtf8Charset(declared)) {
    headers[key] = withUtf8Charset(contentType)
    return
  }
  if (!declared && !isValidUtf8Bytes(bodyBytes)) {
    headers[key] = withUtf8Charset(contentType)
  }
}

export interface ParseMessageOptions {
  /** 字节来自编辑器文本（已按 UTF-8 重编码）：非 UTF-8 charset 需改写为 utf-8 */
  textEncoded?: boolean
}

export function parseMessageBytes(
  message: RequestItem,
  type: MessageType,
  bytes: Uint8Array,
  options: ParseMessageOptions = {}
): RequestItem | null {
  let separator = -1
  for (let index = 0; index <= bytes.length - 4; index++) {
    if (bytes[index] === 13 && bytes[index + 1] === 10
      && bytes[index + 2] === 13 && bytes[index + 3] === 10) {
      separator = index
      break
    }
  }
  if (separator < 0) return null

  let head: string
  try {
    head = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, separator))
  } catch {
    return null
  }
  const lines = head.split('\r\n')
  const headers = parseHeaders(lines.slice(1))
  if (!headers) return null
  const bodyBytes = bytes.subarray(separator + 4)
  if (options.textEncoded) rewriteEditedCharset(headers, bodyBytes)

  if (type === 'request') {
    const match = /^([A-Z]+) (\S+) HTTP\/1\.[01]$/.exec(lines[0])
    if (!match) return null
    const [, method, rawTarget] = match
    const absoluteTarget = /^[a-z][a-z\d+.-]*:\/\//i.test(rawTarget)
    const path = requestTarget({ url: rawTarget })
    const contentType = headerValue(headers, 'content-type')
    const hostHeader = headerValue(headers, 'host') || message.host
    const portMatch = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(hostHeader)
    const host = portMatch ? portMatch[1] : hostHeader
    const targetPort = portMatch ? Number(portMatch[2]) : message.targetPort
    const scheme = message.isTLS || /^https:/i.test(message.url) ? 'https' : 'http'
    return {
      ...message,
      method,
      path,
      host,
      targetPort,
      url: absoluteTarget ? rawTarget : `${scheme}://${hostHeader}${path}`,
      headers,
      hasParams: path.includes('?'),
      requestBody: bytesToBodyString(bodyBytes, contentType),
      requestBodyBase64: bytesToBase64(bodyBytes),
      isModified: true,
      editedByHex: true
    }
  }

  const match = /^HTTP\/1\.[01] (\d{3})(?: .*)?$/.exec(lines[0])
  if (!match) return null
  const statusCode = Number(match[1])
  const contentType = headerValue(headers, 'content-type') || message.contentType
  return {
    ...message,
    statusCode,
    responseHeaders: headers,
    responseBody: bytesToBodyString(bodyBytes, contentType),
    responseBodyBase64: bytesToBase64(bodyBytes),
    contentType,
    isModified: true,
    editedByHex: true
  }
}
