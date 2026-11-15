import { i18n } from '@/i18n'
import { useMessageTransfer } from '@/composables/useMessageTransfer'

/** 响应条目（kind=response）的只读报文视图所需字段。 */
export interface InterceptedResponse {
  id: string
  method: string
  url: string
  timestamp: Date
  statusCode?: number
  responseStatus?: string
  responseHeaders?: Record<string, string>
  responseBody?: string
}

const statusLine = (response: InterceptedResponse): string => {
  const status = response.responseStatus?.trim()
  if (status) return status.startsWith('HTTP/') ? status : `HTTP/1.1 ${status}`
  return response.statusCode ? `HTTP/1.1 ${response.statusCode}` : 'HTTP/1.1'
}

const headerLines = (response: InterceptedResponse, newline: string): string =>
  Object.entries(response.responseHeaders || {})
    .map(([key, value]) => `${key}: ${value}${newline}`)
    .join('')

export function useResponseMessageContent(
  getResponse: () => InterceptedResponse | null | undefined,
  getActiveTab: () => string
) {
  const { downloadText } = useMessageTransfer()

  const getPrettyContent = (): string => {
    const response = getResponse()
    if (!response) return ''
    let content = `${statusLine(response)}\n${headerLines(response, '\n')}\n`
    const body = response.responseBody || ''
    try {
      content += JSON.stringify(JSON.parse(body), null, 2)
    } catch {
      content += body
    }
    return content
  }

  const getRawContent = (): string => {
    const response = getResponse()
    if (!response) return ''
    return `${statusLine(response)}\r\n${headerLines(response, '\r\n')}\r\n${response.responseBody || ''}`
  }

  const getHexContent = (): string => {
    if (!getResponse()) return ''
    const bytes = new TextEncoder().encode(getRawContent())
    const lines: string[] = []
    for (let i = 0; i < bytes.length; i += 16) {
      const chunk = Array.from(bytes.slice(i, i + 16))
      const hex = chunk.map(byte => byte.toString(16).padStart(2, '0'))
      const ascii = chunk.map(byte => (byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'))
      const padded = [...hex, ...Array(16 - hex.length).fill('  ')]
      lines.push(
        `${i.toString(16).padStart(8, '0')}  ${padded.slice(0, 8).join(' ')}  ` +
          `${padded.slice(8).join(' ')}  |${ascii.join('')}|`
      )
    }
    return lines.join('\n')
  }

  const formatTime = (timestamp: Date): string => timestamp.toLocaleTimeString()

  const activeContent = (): string => {
    const tab = getActiveTab()
    if (tab === 'pretty') return getPrettyContent()
    if (tab === 'raw') return getRawContent()
    return getHexContent()
  }

  const copyContent = async (): Promise<void> => {
    const content = activeContent()
    if (!content) return
    try {
      await navigator.clipboard.writeText(content)
    } catch (error) {
      console.error(i18n.global.t('proxy.intercept.msgViewer.copyFailed'), error)
    }
  }

  const exportContent = async (): Promise<void> => {
    const content = activeContent()
    if (!content) return
    await downloadText({
      content,
      filename: `response_${getResponse()?.id || 'unknown'}_${getActiveTab()}.txt`
    })
  }

  return {
    getPrettyContent,
    getRawContent,
    getHexContent,
    formatTime,
    copyContent,
    exportContent
  }
}
