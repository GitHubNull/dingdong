import { i18n } from '@/i18n'
/**
 * 拦截请求报文内容构建与复制/导出。
 * 保留 RequestMessageViewer 原有的 pretty / raw / hex 三种输出格式。
 */
export interface InterceptedRequest {
  id: string
  method: string
  url: string
  timestamp: Date
  headers: Record<string, string>
  body?: string
  requestBody?: string
  kind?: string
  direction?: string
  frameType?: string
}

const WS_DIRECTION_LABEL: Record<string, string> = {
  c2s: 'proxy.intercept.msgViewer.c2s',
  s2c: 'proxy.intercept.msgViewer.s2c'
}

const isWsFrame = (request: InterceptedRequest): boolean => request.kind === 'websocket'

/** WS 帧条目渲染为帧布局；binary 帧 body 为 Base64。 */
const buildWsFrameContent = (request: InterceptedRequest, newline: string): string => {
  const direction = i18n.global.t(WS_DIRECTION_LABEL[request.direction || ''] || 'proxy.intercept.msgViewer.frameFallback')
  const frameType = request.frameType === 'binary' ? 'BINARY' : 'TEXT'
  let content = `WS ${direction} | ${frameType} | ${request.url}${newline}${newline}`
  const body = request.body || request.requestBody || ''
  if (request.frameType === 'binary') {
    const bytes = body.length > 0 ? Math.floor((body.length * 3) / 4) : 0
    content += `${i18n.global.t('proxy.intercept.msgViewer.binaryFrame', { bytes })}${newline}${body}`
  } else {
    content += body
  }
  return content
}

export function useMessageContent(
  getRequest: () => InterceptedRequest | null | undefined,
  getActiveTab: () => string
) {
  const getPrettyContent = (): string => {
    const request = getRequest()
    if (!request) return ''

    if (isWsFrame(request)) {
      return buildWsFrameContent(request, '\n')
    }

    // 构建完整的 HTTP 请求格式
    let content = `${request.method} ${request.url} HTTP/1.1\n`

    // 添加请求头
    Object.entries(request.headers).forEach(([key, value]) => {
      content += `${key}: ${value}\n`
    })

    content += '\n'

    // 添加请求体
    if (request.body || request.requestBody) {
      const body = request.body || request.requestBody || ''
      try {
        // 尝试格式化 JSON
        const jsonBody = JSON.parse(body)
        content += JSON.stringify(jsonBody, null, 2)
      } catch {
        // 如果不是 JSON，直接显示
        content += body
      }
    }

    return content
  }

  const getRawContent = (): string => {
    const request = getRequest()
    if (!request) return ''

    if (isWsFrame(request)) {
      return buildWsFrameContent(request, '\r\n')
    }

    // 原始 HTTP 请求格式
    let content = `${request.method} ${request.url} HTTP/1.1\r\n`

    Object.entries(request.headers).forEach(([key, value]) => {
      content += `${key}: ${value}\r\n`
    })

    content += '\r\n'

    if (request.body || request.requestBody) {
      content += request.body || request.requestBody || ''
    }

    return content
  }

  const getHexContent = (): string => {
    if (!getRequest()) return ''

    const rawContent = getRawContent()
    const encoder = new TextEncoder()
    const bytes = encoder.encode(rawContent)

    let hexContent = ''
    for (let i = 0; i < bytes.length; i += 16) {
      // 地址
      const address = i.toString(16).padStart(8, '0')
      hexContent += address + '  '

      // 十六进制值
      const hexBytes: string[] = []
      const asciiBytes: string[] = []

      for (let j = 0; j < 16; j++) {
        if (i + j < bytes.length) {
          const byte = bytes[i + j]
          hexBytes.push(byte.toString(16).padStart(2, '0'))
          asciiBytes.push(byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.')
        } else {
          hexBytes.push('  ')
          asciiBytes.push(' ')
        }
      }

      hexContent += hexBytes.slice(0, 8).join(' ') + '  '
      hexContent += hexBytes.slice(8).join(' ') + '  |'
      hexContent += asciiBytes.join('') + '|\n'
    }

    return hexContent
  }

  const formatTime = (timestamp: Date): string => {
    return timestamp.toLocaleTimeString()
  }

  const getActiveContent = (): string => {
    const activeTab = getActiveTab()
    return activeTab === 'pretty' ? getPrettyContent() :
      activeTab === 'raw' ? getRawContent() :
        getHexContent()
  }

  const copyContent = async (): Promise<void> => {
    const content = getActiveContent()

    try {
      await navigator.clipboard.writeText(content)
      console.log('内容已复制到剪贴板')
    } catch (err) {
      console.error('复制失败:', err)
    }
  }

  const exportContent = (): void => {
    const content = getActiveContent()

    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `request_${getRequest()?.id || 'unknown'}_${getActiveTab()}.txt`
    a.click()
    URL.revokeObjectURL(url)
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
