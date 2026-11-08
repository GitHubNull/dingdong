import type { RequestItem } from '../../services/api'
import { tryDecompressContent } from './decompress'
import { generateMediaRenderHint } from './media'
import { i18n } from '@/i18n'

/**
 * 格式化HTTP请求为原始报文格式
 * @param request 请求对象
 * @returns 格式化后的HTTP原始报文字符串
 */
export function formatHttpRequest(request: RequestItem): string {
  // 构造请求行
  const url = request.url || request.path || '/'
  const method = request.method || 'GET'
  
  // 处理URL，确保以/开头
  let path = url
  if (!path.startsWith('/')) {
    // 如果是完整URL，提取path部分
    try {
      const urlObj = new URL(url.startsWith('http') ? url : `http://${request.host}${url}`)
      path = urlObj.pathname + urlObj.search + urlObj.hash
    } catch {
      path = url.startsWith('/') ? url : `/${url}`
    }
  }
  
  // HTTP版本
  const httpVersion = 'HTTP/1.1'
  
  // 请求行
  const requestLine = `${method} ${path} ${httpVersion}`
  
  // 处理请求头
  const headers = request.headers || {}
  const headerLines: string[] = []
  
  // 确保Host头存在
  if (!headers['Host'] && !headers['host']) {
    headerLines.push(`Host: ${request.host}`)
  }
  
  // 添加其他头部
  Object.entries(headers).forEach(([key, value]) => {
    // 跳过某些自动生成的头部
    if (key.toLowerCase() !== 'host' || !headerLines.some(h => h.toLowerCase().startsWith('host:'))) {
      headerLines.push(`${key}: ${value}`)
    }
  })
  
  // 处理请求体
  const body = request.requestBody || ''
  
  // 如果有请求体但没有Content-Length，添加它
  if (body && !headers['Content-Length'] && !headers['content-length']) {
    const bodyLength = new TextEncoder().encode(body).length
    headerLines.push(`Content-Length: ${bodyLength}`)
  }
  
  // 组装完整的HTTP请求
  const httpRequest = [
    requestLine,
    ...headerLines,
    '', // 空行分隔头部和体
    body
  ].join('\r\n')
  
  return httpRequest
}

/**
 * 格式化HTTP响应为原始报文格式
 * @param request 请求对象（包含响应数据）
 * @returns 格式化后的HTTP响应原始报文字符串，如果没有响应数据则返回null
 */
export function formatHttpResponse(request: RequestItem): string | null {
  // 检查是否有响应数据
  if (!request.statusCode && !request.responseBody && !request.responseHeaders) {
    return null
  }
  
  // HTTP版本和状态行
  const httpVersion = 'HTTP/1.1'
  const statusCode = request.statusCode || 200
  
  // 状态消息映射
  const statusMessages: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    204: 'No Content',
    301: 'Moved Permanently',
    302: 'Found',
    304: 'Not Modified',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    500: 'Internal Server Error',
    502: 'Bad Gateway',
    503: 'Service Unavailable'
  }
  
  const statusMessage = statusMessages[statusCode] || 'Unknown'
  const statusLine = `${httpVersion} ${statusCode} ${statusMessage}`
  
  // 处理响应头 - 增强处理逻辑
  let headers: string | Record<string, string> = request.responseHeaders || {}
  const headerLines: string[] = []
  
  console.log('🔍 [DEBUG] 响应头调试信息:', {
    originalHeaders: headers,
    headerType: typeof headers,
    requestId: request.id,
    statusCode: statusCode,
    hasResponseHeaders: !!request.responseHeaders,
    headersKeys: headers ? Object.keys(headers) : []
  })
  
  // 处理可能的字符串格式的响应头
  if (typeof headers === 'string') {
    const rawHeaderString: string = headers
    try {
      // 首先尝试JSON解析
      headers = JSON.parse(rawHeaderString)
      console.log('JSON解析成功:', headers)
    } catch (e) {
      console.log('JSON解析失败，尝试手动解析')
      // 如果解析失败，尝试手动解析标准HTTP头部格式
      const originalHeaders: string = rawHeaderString
      const parsedHeaders: Record<string, string> = {}

      // 分割成行处理
      const lines = originalHeaders.split(/\r?\n/)
      for (const line of lines) {
        const match = line.match(/^([^:]+):\s*(.+)$/)
        if (match) {
          parsedHeaders[match[1].trim()] = match[2].trim()
        }
      }
      headers = parsedHeaders
      console.log('手动解析结果:', parsedHeaders)
    }
  }
  
  // 确保 headers 是对象类型
  if (headers && typeof headers === 'object') {
    Object.entries(headers as Record<string, string>).forEach(([key, value]) => {
      if (key && value !== undefined && value !== null) {
        headerLines.push(`${key}: ${value}`)
      }
    })
  }
  
  console.log('🔍 [DEBUG] 最终响应头处理结果:', {
    headerLinesCount: headerLines.length,
    headerLines: headerLines,
    requestId: request.id,
    hasContent: !!request.responseBody,
    contentType: request.contentType
  })
  
  // 如果没有响应头，但有响应数据，至少添加基本头部
  if (headerLines.length === 0 && (request.responseBody || request.contentType)) {
    console.log('🔍 [DEBUG] 没有响应头，添加基本头部信息')
    
    if (request.contentType) {
      headerLines.push(`Content-Type: ${request.contentType}`)
    }
    if (request.responseLength) {
      headerLines.push(`Content-Length: ${request.responseLength}`)
    }
    
    // 如果还是没有头部，添加一个说明性注释
    if (headerLines.length === 0) {
      // 计算响应体大小
      const bodySize = request.responseBody ? new TextEncoder().encode(request.responseBody).length : 0
      if (bodySize > 0) {
        headerLines.push(`Content-Length: ${bodySize}`)
      }
      
      // 添加说明注释
      headerLines.push('')
      headerLines.push(i18n.global.t('request.raw.noHeadersComment1'))
      headerLines.push(i18n.global.t('request.raw.noHeadersComment2'))
    }
  }
  
  // 处理响应体 - 增强解码逻辑
  let body = request.responseBody || ''
  const headerRecord = typeof headers === 'object' && headers !== null ? headers : {}
  const contentType = request.contentType || headerRecord['Content-Type'] || headerRecord['content-type'] || ''
  const contentEncoding = headerRecord['Content-Encoding'] || headerRecord['content-encoding'] || ''
  
  console.log('响应解码调试:', {
    originalBody: body?.substring(0, 100),
    contentType,
    contentEncoding,
    bodyType: typeof body,
    bodyLength: body?.length
  })
  
  // 使用增强的解压缩功能处理响应体
  if (body && typeof body === 'string') {
    console.log('🔍 准备解压缩响应体:', {
      bodyLength: body.length,
      contentType,
      contentEncoding,
      isGzipEncoded: contentEncoding.toLowerCase().includes('gzip'),
      firstBytes: Array.from(body.substring(0, 10)).map(c => '0x' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ')
    })
    
    try {
      const originalBody = body
      body = tryDecompressContent(body, contentType, contentEncoding)
      
      if (body !== originalBody) {
        console.log('🎉 内容解压缩/解码成功，原始长度:', originalBody.length, '解压后长度:', body.length)
      } else {
        console.log('📝 内容无需解压缩')
      }
    } catch (error) {
      console.error('❌ 内容解压缩/解码失败:', error)
      // 如果解压缩失败，提供友好提示
      if (contentType.includes('javascript') || contentType.includes('css') || contentType.includes('text/')) {
        body = i18n.global.t('request.raw.gzipFailBody', {
          len: body.length,
          type: contentType,
          encoding: contentEncoding,
          msg: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }
  
  // 如果有响应体但没有Content-Length，添加它
  if (body && !headerRecord['Content-Length'] && !headerRecord['content-length']) {
    const bodyLength = new TextEncoder().encode(body).length
    headerLines.push(`Content-Length: ${bodyLength}`)
  }
  
  // 组装完整的HTTP响应
  const httpResponse = [
    statusLine,
    ...headerLines,
    '', // 空行分隔头部和体
    body
  ].join('\r\n')
  
  return httpResponse
}

/**
 * 格式化完整的HTTP交互（请求+响应）
 * @param request 请求对象
 * @returns 格式化后的完整HTTP交互字符串
 */
export function formatFullHttpTransaction(request: RequestItem): string {
  const httpRequest = formatHttpRequest(request)
  const httpResponse = formatHttpResponse(request)
  const mediaHint = generateMediaRenderHint(request)
  
  if (httpResponse) {
    const parts = [
      '# HTTP Request',
      httpRequest,
      '',
      '# HTTP Response', 
      httpResponse
    ]
    
    // 添加媒体类型渲染提示
    if (mediaHint) {
      parts.push(mediaHint)
    }
    
    return parts.join('\r\n')
  } else {
    return [
      '# HTTP Request',
      httpRequest,
      '',
      '# HTTP Response',
      '(No response captured)'
    ].join('\r\n')
  }
}
