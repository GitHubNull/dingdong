/**
 * HTTP视图组合式函数
 * 提供HTTP消息格式化、显示模式切换等功能
 */

import { ref, computed } from 'vue'
import type { RequestItem } from '../services/api'
import { DEFAULT_CODE_FONT_FAMILY } from '../stores/codeFontModel'
import { base64DecodeUTF8, stringToHex, htmlEncode, urlDecode } from '../utils/encoding'

export type ViewMode = 'raw' | 'pretty' | 'hex' | 'render'
export type MessageType = 'request' | 'response'

export interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

export interface UseHttpViewerOptions {
  /** 初始视图模式 */
  initialViewMode?: ViewMode
  /** 初始字体设置 */
  initialFontSettings?: FontSettings
  /** 是否自动解码Base64 */
  autoDecodeBase64?: boolean
  /** 最大显示长度 */
  maxDisplayLength?: number
}

const DEFAULT_FONT_SETTINGS: FontSettings = {
  family: DEFAULT_CODE_FONT_FAMILY,
  size: 13,
  lineHeight: 1.4
}

export function useHttpViewer(options: UseHttpViewerOptions = {}) {
  const {
    initialViewMode = 'raw',
    initialFontSettings = DEFAULT_FONT_SETTINGS,
    autoDecodeBase64 = true,
    maxDisplayLength = 1000000 // 1MB
  } = options
  
  // 状态
  const viewMode = ref<ViewMode>(initialViewMode)
  const fontSettings = ref<FontSettings>({ ...initialFontSettings })
  const currentRequest = ref<RequestItem | null>(null)
  const messageType = ref<MessageType>('request')
  
  // 计算属性：当前显示的内容
  const currentContent = computed(() => {
    if (!currentRequest.value) return ''
    
    if (messageType.value === 'request') {
      return getRequestContent(currentRequest.value)
    } else {
      return getResponseContent(currentRequest.value)
    }
  })
  
  // 计算属性：当前显示的头部信息
  const currentHeaders = computed(() => {
    if (!currentRequest.value) return {}
    
    if (messageType.value === 'request') {
      return currentRequest.value.headers || {}
    } else {
      return currentRequest.value.responseHeaders || {}
    }
  })
  
  // 计算属性：格式化后的内容
  const formattedContent = computed(() => {
    const content = currentContent.value
    if (!content) return ''
    
    switch (viewMode.value) {
      case 'raw':
        return formatRawContent(content)
      case 'pretty':
        return formatPrettyContent(content)
      case 'hex':
        return formatHexContent(content)
      case 'render':
        return formatRenderContent(content)
      default:
        return content
    }
  })
  
  // 计算属性：内容统计信息
  const contentStats = computed(() => {
    const content = currentContent.value
    const headers = currentHeaders.value
    
    return {
      contentLength: content.length,
      contentBytes: new TextEncoder().encode(content).length,
      headersCount: Object.keys(headers).length,
      lineCount: content.split('\n').length,
      wordCount: content.split(/\s+/).filter(word => word.length > 0).length
    }
  })
  
  // 计算属性：字体样式
  const fontStyle = computed(() => ({
    fontFamily: fontSettings.value.family,
    fontSize: `${fontSettings.value.size}px`,
    lineHeight: fontSettings.value.lineHeight
  }))
  
  // 获取请求内容
  function getRequestContent(request: RequestItem): string {
    if (!request.requestBody) return ''
    
    if (typeof request.requestBody === 'string') {
      // 尝试Base64解码
      if (autoDecodeBase64 && isBase64(request.requestBody)) {
        try {
          return base64DecodeUTF8(request.requestBody)
        } catch {
          return request.requestBody
        }
      }
      return request.requestBody
    }
    
    return '[Binary Content]'
  }
  
  // 获取响应内容
  function getResponseContent(request: RequestItem): string {
    if (!request.responseBody) return ''
    
    if (typeof request.responseBody === 'string') {
      // 尝试Base64解码
      if (autoDecodeBase64 && isBase64(request.responseBody)) {
        try {
          return base64DecodeUTF8(request.responseBody)
        } catch {
          return request.responseBody
        }
      }
      return request.responseBody
    }
    
    return '[Binary Content]'
  }
  
  // 格式化原始内容
  function formatRawContent(content: string): string {
    if (content.length > maxDisplayLength) {
      return content.substring(0, maxDisplayLength) + '\n\n[Content truncated...]'
    }
    return content
  }
  
  // 格式化美化内容
  function formatPrettyContent(content: string): string {
    try {
      // 尝试JSON格式化
      if (isJsonContent(content)) {
        const parsed = JSON.parse(content)
        return JSON.stringify(parsed, null, 2)
      }
      
      // 尝试XML格式化
      if (isXmlContent(content)) {
        return formatXml(content)
      }
      
      // URL编码内容解码
      if (isUrlEncodedContent(content)) {
        return content.split('&')
          .map(pair => {
            const [key, value] = pair.split('=')
            return `${urlDecode(key || '')}: ${urlDecode(value || '')}`
          })
          .join('\n')
      }
      
      // 默认返回原始内容
      return formatRawContent(content)
    } catch {
      return formatRawContent(content)
    }
  }
  
  // 格式化十六进制内容
  function formatHexContent(content: string): string {
    return stringToHex(content, 16)
  }
  
  // 格式化渲染内容
  function formatRenderContent(content: string): string {
    // HTML内容需要转义以防止XSS
    if (isHtmlContent(content)) {
      return htmlEncode(content)
    }
    
    // 其他内容类型的渲染处理
    return formatRawContent(content)
  }
  
  // 辅助函数：检查是否为Base64
  function isBase64(str: string): boolean {
    try {
      return btoa(atob(str)) === str
    } catch {
      return false
    }
  }
  
  // 辅助函数：检查是否为JSON内容
  function isJsonContent(content: string): boolean {
    try {
      JSON.parse(content)
      return true
    } catch {
      return false
    }
  }
  
  // 辅助函数：检查是否为XML内容
  function isXmlContent(content: string): boolean {
    return content.trimStart().startsWith('<') && content.trimEnd().endsWith('>')
  }
  
  // 辅助函数：检查是否为URL编码内容
  function isUrlEncodedContent(content: string): boolean {
    return content.includes('=') && content.includes('&') && !content.includes(' ')
  }
  
  // 辅助函数：检查是否为HTML内容
  function isHtmlContent(content: string): boolean {
    return /<[^>]*>/g.test(content)
  }
  
  // 辅助函数：简单XML格式化
  function formatXml(xml: string): string {
    let formatted = ''
    let indent = 0
    const tab = '  '
    
    xml.split(/>\s*</).forEach((element, index) => {
      if (index > 0) formatted += '<'
      if (element.match(/^\/\w/)) indent--
      formatted += tab.repeat(indent) + element + (index < xml.split(/>\s*</).length - 1 ? '>\n' : '')
      if (element.match(/^<?\w[^>]*[^/]$/)) indent++
    })
    
    return formatted
  }
  
  // 切换视图模式
  const switchViewMode = (mode: ViewMode) => {
    viewMode.value = mode
  }
  
  // 切换消息类型
  const switchMessageType = (type: MessageType) => {
    messageType.value = type
  }
  
  // 设置当前请求
  const setCurrentRequest = (request: RequestItem | null) => {
    currentRequest.value = request
  }
  
  // 更新字体设置
  const updateFontSettings = (settings: Partial<FontSettings>) => {
    Object.assign(fontSettings.value, settings)
  }
  
  // 重置字体设置
  const resetFontSettings = () => {
    fontSettings.value = { ...DEFAULT_FONT_SETTINGS }
  }
  
  // 复制内容到剪贴板
  const copyContent = async () => {
    try {
      await navigator.clipboard.writeText(formattedContent.value)
      return true
    } catch {
      return false
    }
  }
  
  // 下载内容为文件
  const downloadContent = (filename?: string) => {
    const content = formattedContent.value
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    
    const a = document.createElement('a')
    a.href = url
    a.download = filename || `http-content-${Date.now()}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }
  
  // 搜索内容
  const searchInContent = (query: string): number[] => {
    if (!query) return []
    
    const content = formattedContent.value.toLowerCase()
    const searchQuery = query.toLowerCase()
    const positions: number[] = []
    
    let index = 0
    while (index < content.length) {
      const found = content.indexOf(searchQuery, index)
      if (found === -1) break
      positions.push(found)
      index = found + 1
    }
    
    return positions
  }
  
  return {
    // 状态
    viewMode,
    messageType,
    currentRequest,
    fontSettings,
    currentContent,
    currentHeaders,
    formattedContent,
    contentStats,
    fontStyle,
    
    // 方法
    switchViewMode,
    switchMessageType,
    setCurrentRequest,
    updateFontSettings,
    resetFontSettings,
    copyContent,
    downloadContent,
    searchInContent
  }
}