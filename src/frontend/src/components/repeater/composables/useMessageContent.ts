import { computed } from 'vue'
import type { RequestItem } from '../../../services/api'

export type MessageType = 'request' | 'response'

const STATUS_TEXTS: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  302: 'Found',
  304: 'Not Modified',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  500: 'Internal Server Error'
}

export const getStatusText = (statusCode: number): string => STATUS_TEXTS[statusCode] || 'Unknown'

export function formatHeaderValue(value: string | string[]): string {
  return Array.isArray(value) ? value.join(', ') : String(value)
}

/** 由报文对象生成可展示的原始文本（请求行/状态行 + headers + body） */
export function buildMessageContent(message: RequestItem | null, type: MessageType): string {
  if (!message) return ''
  const headers = type === 'request' ? (message.headers || {}) : (message.responseHeaders || {})
  const body = type === 'request' ? message.requestBody : message.responseBody

  const lines: string[] = []
  if (type === 'request') {
    lines.push(`${message.method} ${message.path} HTTP/1.1`)
  } else {
    lines.push(`HTTP/1.1 ${message.statusCode} ${getStatusText(message.statusCode || 0)}`)
  }
  Object.entries(headers).forEach(([key, value]) => {
    lines.push(`${key}: ${formatHeaderValue(value)}`)
  })
  lines.push('')
  if (body) {
    lines.push(String(body))
  } else {
    // 无正文也须保留分隔空行，原始文本才能与线缆字节（\r\n\r\n）互转
    lines.push('')
  }
  return lines.join('\r\n')
}

export function useMessageContent(
  getMessage: () => RequestItem | null,
  getType: () => MessageType
) {
  const headers = computed<Record<string, string | string[]>>(() => {
    const message = getMessage()
    if (!message) return {}
    return getType() === 'request' ? (message.headers || {}) : (message.responseHeaders || {})
  })

  const headerEntries = computed(() => Object.entries(headers.value))

  const renderHeaders = computed<Record<string, string>>(() => {
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(headers.value)) {
      result[key] = formatHeaderValue(value)
    }
    return result
  })

  const bodyContent = computed(() => {
    const message = getMessage()
    if (!message) return ''
    const raw = getType() === 'request' ? message.requestBody : message.responseBody
    return raw ? String(raw) : ''
  })

  const hasBody = computed(() => Boolean(bodyContent.value))

  const contentType = computed(() => {
    const message = getMessage()
    if (!message) return 'text/plain'
    const normalize = (value: string | string[] | undefined): string => {
      if (!value) return 'text/plain'
      return Array.isArray(value) ? value.join(', ') : value
    }
    if (getType() === 'request') {
      return normalize(headers.value['content-type'] || headers.value['Content-Type'])
    }
    return message.contentType ||
      normalize(headers.value['content-type'] || headers.value['Content-Type'])
  })

  const statusText = computed(() => getStatusText(getMessage()?.statusCode ?? 0))

  const generateContent = (): string => buildMessageContent(getMessage(), getType())

  const generateRenderContent = (): string => {
    const message = getMessage()
    if (!message) return ''
    const lines: string[] = []
    if (getType() === 'request') {
      lines.push(`${message.method} ${message.host || ''}${message.path} HTTP/1.1`)
    } else {
      lines.push(`HTTP/1.1 ${message.statusCode} ${getStatusText(message.statusCode || 0)}`)
    }
    headerEntries.value.forEach(([key, value]) => {
      lines.push(`${key}: ${formatHeaderValue(value)}`)
    })
    lines.push('')
    if (hasBody.value) {
      lines.push(bodyContent.value)
    }
    return lines.join('\r\n')
  }

  return {
    headers,
    headerEntries,
    renderHeaders,
    bodyContent,
    hasBody,
    contentType,
    statusText,
    generateContent,
    generateRenderContent
  }
}
