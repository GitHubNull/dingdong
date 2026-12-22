import type { RequestItem } from '@/services/api'
import { absoluteUrl } from './requestTarget'
import { requestHeaderLines } from './httpHeaders'
import { base64ToBytes, bytesToBase64, isBinaryContentType } from './encoding'

/** 传输层帧头由 curl 自行计算，避免与 --data-* 实际发送字节不一致。 */
const EXCLUDED_HEADERS = new Set(['content-length', 'transfer-encoding'])

/** POSIX shell 单引号转义：内嵌单引号写作 '\''。 */
export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function headerValue(headers: Record<string, string> | undefined, name: string): string {
  if (!headers) return ''
  const entry = Object.entries(headers).find(([key]) => key.trim().toLowerCase() === name)
  return entry ? String(entry[1]) : ''
}

function curlHeaderLines(request: RequestItem): string[] {
  return requestHeaderLines(request).filter((line) => {
    const separator = line.indexOf(':')
    if (separator <= 0) return true
    return !EXCLUDED_HEADERS.has(line.slice(0, separator).trim().toLowerCase())
  })
}

/** 请求体原始字节：优先 base64（保真），缺失时按文本/二进制类型从 requestBody 还原。 */
export function requestBodyBytes(request: RequestItem): Uint8Array {
  if (request.requestBodyBase64) {
    const decoded = base64ToBytes(request.requestBodyBase64)
    if (decoded && decoded.length > 0) return decoded
  }
  const body = request.requestBody ? String(request.requestBody) : ''
  if (!body) return new Uint8Array()
  if (isBinaryContentType(headerValue(request.headers, 'content-type'))) {
    const decoded = base64ToBytes(body)
    if (decoded) return decoded
  }
  return new TextEncoder().encode(body)
}

function decodeBodyText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * 由完整请求（含请求头与请求体）构建可直接重放的 cURL 命令。
 * 文本请求体用 --data-raw；非 UTF-8/含 NUL 的二进制体走 base64 进程替换保持字节精确。
 */
export function buildCurlCommand(request: RequestItem): string {
  const method = (request.method || 'GET').toUpperCase()
  const parts = ['curl', '-X', shellSingleQuote(method), shellSingleQuote(absoluteUrl(request))]
  for (const line of curlHeaderLines(request)) {
    parts.push('-H', shellSingleQuote(line))
  }
  const bodyBytes = requestBodyBytes(request)
  if (bodyBytes.length > 0) {
    const text = decodeBodyText(bodyBytes)
    if (text !== null) {
      parts.push('--data-raw', shellSingleQuote(text))
    } else {
      parts.push(`--data-binary @<(printf '%s' ${shellSingleQuote(bytesToBase64(bodyBytes))} | base64 -d)`)
    }
  }
  return parts.join(' ')
}
