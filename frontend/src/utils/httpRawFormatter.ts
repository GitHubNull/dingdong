/**
 * HTTP原始报文格式化工具
 * 将RequestItem转换为标准的HTTP原始报文格式
 */

import type { RequestItem } from '../services/api'
import * as pako from 'pako'

/**
 * Gzip解压缩工具函数
 * @param compressedData 压缩后的数据
 * @returns 解压缩后的文本
 */
export function decompressGzip(compressedData: Uint8Array): string {
  try {
    const decompressed = pako.inflate(compressedData, { to: 'string' })
    return decompressed
  } catch (error) {
    console.warn('Gzip解压缩失败:', error)
    throw error
  }
}

/**
 * 检测内容是否为gzip压缩格式
 * @param data 数据
 * @returns 是否为gzip格式
 */
export function isGzipCompressed(data: string): boolean {
  // 检测gzip魔数（前两个字节为0x1f 0x8b）
  if (data.length < 2) return false
  
  // 尝试将字符串转换为字节数组
  try {
    const bytes = new Uint8Array(data.length)
    for (let i = 0; i < data.length; i++) {
      bytes[i] = data.charCodeAt(i)
    }
    
    // 检查gzip魔数
    return bytes[0] === 0x1f && bytes[1] === 0x8b
  } catch {
    return false
  }
}

/**
 * 尝试解压缩内容
 * @param content 原始内容
 * @param contentType 内容类型
 * @param contentEncoding 内容编码
 * @returns 解压缩后的内容
 */
export function tryDecompressContent(content: string, contentType: string = '', contentEncoding: string = ''): string {
  if (!content) return content
  
  console.log('🗗️ 尝试解压缩内容:', {
    contentLength: content.length,
    contentType,
    contentEncoding,
    firstBytes: Array.from(content.substring(0, 10)).map(c => '0x' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ')
  })
  
  // 检测是否为需要解压缩的文本文件
  const isJavaScript = contentType.toLowerCase().includes('javascript') || contentType.toLowerCase().includes('application/javascript')
  const isASPX = contentType.toLowerCase().includes('aspx') || contentType.toLowerCase().includes('text/html')
  const isTextFile = contentType.toLowerCase().includes('text/') || isJavaScript || isASPX
  
  // 检测gzip魔数 (0x1f, 0x8b)
  const hasGzipMagic = content.length >= 2 && 
    content.charCodeAt(0) === 0x1F && 
    content.charCodeAt(1) === 0x8B
  
  // 如果有gzip编码头或检测到gzip魔数
  if (contentEncoding.toLowerCase().includes('gzip') || hasGzipMagic) {
    console.log('🗗️ 检测到gzip压缩数据，开始解压缩...')
    try {
      // 直接将字符串转换为Uint8Array
      const bytes = new Uint8Array(content.length)
      for (let i = 0; i < content.length; i++) {
        bytes[i] = content.charCodeAt(i) & 0xFF
      }
      
      console.log('🔍 Gzip数据检查:', {
        length: bytes.length,
        magic: `0x${bytes[0].toString(16)}${bytes[1].toString(16)}`,
        method: bytes[2],
        isValidGzip: bytes[0] === 0x1F && bytes[1] === 0x8B && bytes[2] === 0x08
      })
      
      const decompressed = pako.inflate(bytes, { to: 'string' })
      console.log('✅ Gzip解压缩成功! 原始长度:', content.length, '解压后长度:', decompressed.length)
      return decompressed
    } catch (error) {
      console.error('❌ Gzip解压缩失败:', error)
      const errorMessage = error instanceof Error ? error.message : String(error)
      return `[Gzip解压缩失败]

错误信息: ${errorMessage}
原始长度: ${content.length} 字节
Content-Type: ${contentType}
Content-Encoding: ${contentEncoding}

原始数据头部分析:
${Array.from(content.substring(0, 16)).map((c, i) => 
  `字节${i}: 0x${c.charCodeAt(0).toString(16).padStart(2, '0')} (${c.charCodeAt(0)})`).join('\n')}

这可能是由于：
1. 数据传输过程中被损坏
2. 不是标准的gzip格式
3. 编码转换问题

原始内容预览:
${content.substring(0, 200)}${content.length > 200 ? '...' : ''}`
    }
  }
  
  // 对于JavaScript/ASPX等文本文件，如果包含乱码字符，强制尝试解压缩
  if (isTextFile && /[^\x20-\x7E\r\n\t]/.test(content.substring(0, 200))) {
    console.log('🗗️ 文本文件包含二进制字符，强制尝试gzip解压缩...')
    
    // 检查是否像gzip数据
    const bytes = new Uint8Array(content.length)
    for (let i = 0; i < content.length; i++) {
      bytes[i] = content.charCodeAt(i) & 0xFF
    }
    
    // 如果前两个字节是gzip魔数
    if (bytes[0] === 0x1F && bytes[1] === 0x8B) {
      try {
        const decompressed = pako.inflate(bytes, { to: 'string' })
        console.log('✅ 强制gzip解压缩成功! 解压后长度:', decompressed.length)
        return decompressed
      } catch (error) {
        console.warn('⚠️ 强制gzip解压缩失败:', error)
      }
    }
    
    // 如果不是gzip，返回友好的错误信息
    return `[JavaScript/ASPX文件显示异常]

文件信息:
- 类型: ${contentType}
- 编码: ${contentEncoding || '未指定'}
- 大小: ${content.length} 字符
- 问题: 包含二进制字符，可能被压缩或编码

建议解决方案:
1. 检查服务器是否正确设置了Content-Encoding
2. 确认文件是否被gzip压缩但缺少正确的响应头
3. 尝试使用其他工具解压缩

字节分析(前16字节):
${Array.from(content.substring(0, 16)).map((c, i) => 
  `${i.toString().padStart(2, '0')}: 0x${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(' ')}

如果这是压缩文件，请确保服务器设置了正确的Content-Encoding头。`
  }
  
  console.log('✅ 内容无需解压缩，直接返回')
  return content
}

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
      headerLines.push('# 注意: 此响应没有响应头（这在某些简单的API响应中是正常的）')
      headerLines.push('# 例如: Firefox网络探测、健康检查端点等')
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
        body = `[内容可能被gzip压缩，解压缩失败]\n原始内容长度: ${body.length} 字符\nContent-Type: ${contentType}\nContent-Encoding: ${contentEncoding}\n\n如需查看原始内容，请切换到二进制模式或使用专用工具。\n\n错误信息: ${error instanceof Error ? error.message : String(error)}`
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

/**
 * 复制HTTP原始报文到剪贴板
 * @param request 请求对象
 * @param includeResponse 是否包含响应（默认true）
 */
export async function copyHttpRawToClipboard(request: RequestItem, includeResponse: boolean = true): Promise<void> {
  try {
    let content: string
    
    if (includeResponse) {
      content = formatFullHttpTransaction(request)
    } else {
      content = formatHttpRequest(request)
    }
    
    await navigator.clipboard.writeText(content)
  } catch (error) {
    console.error('复制HTTP原始报文失败:', error)
    throw new Error('复制失败，请检查浏览器权限')
  }
}

/**
 * 检测内容类型是否为可渲染的媒体类型
 */
export function isRenderableMediaType(contentType: string): { isRenderable: boolean; mediaType: string } {
  if (!contentType) return { isRenderable: false, mediaType: 'unknown' }
  
  const type = contentType.toLowerCase().split(';')[0].trim()
  
  // 图片类型
  if (type.startsWith('image/')) {
    return { isRenderable: true, mediaType: 'image' }
  }
  
  // 视频类型
  if (type.startsWith('video/')) {
    return { isRenderable: true, mediaType: 'video' }
  }
  
  // 音频类型
  if (type.startsWith('audio/')) {
    return { isRenderable: true, mediaType: 'audio' }
  }
  
  // PDF类型
  if (type === 'application/pdf') {
    return { isRenderable: true, mediaType: 'pdf' }
  }
  
  return { isRenderable: false, mediaType: 'text' }
}

/**
 * 为媒体类型生成渲染提示和预览
 */
export function generateMediaRenderHint(request: RequestItem): string {
  const contentType = request.contentType || ''
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  
  if (!isRenderable) return ''
  
  const protocol = request.isTLS ? 'https://' : 'http://'
  const fullUrl = `${protocol}${request.host}${request.url || request.path || ''}`
  const fileExt = contentType.split('/')[1] || 'file'
  
  switch (mediaType) {
    case 'image':
      return `\n\n# 🖼️ 图片预览\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o image.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：可在新标签页中直接打开查看`
    case 'video':
      return `\n\n# 🎬 视频文件\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o video.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用视频播放器打开`
    case 'audio':
      return `\n\n# 🎵 音频文件\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o audio.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用音频播放器打开`
    case 'pdf':
      return `\n\n# 📄 PDF文档\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o document.pdf\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用PDF阅读器打开`
    default:
      return ''
  }
}

/**
 * 生成媒体预览HTML（用于在界面中显示）
 */
export function generateMediaPreviewHtml(request: RequestItem): string {
  const contentType = request.contentType || ''
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  
  if (!isRenderable) return ''
  
  const protocol = request.isTLS ? 'https://' : 'http://'
  const fullUrl = `${protocol}${request.host}${request.url || request.path || ''}`
  
  switch (mediaType) {
    case 'image':
      return `<div class="media-preview">
        <p><strong>🖼️ 图片预览</strong></p>
        <img src="${fullUrl}" alt="Image Preview" style="max-width: 100%; max-height: 400px; border: 1px solid #ddd;" 
             onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载图片预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'video':
      return `<div class="media-preview">
        <p><strong>🎬 视频预览</strong></p>
        <video controls style="max-width: 100%; max-height: 400px;" 
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          您的浏览器不支持视频标签。
        </video>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载视频预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'audio':
      return `<div class="media-preview">
        <p><strong>🎵 音频预览</strong></p>
        <audio controls style="width: 100%;" 
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          您的浏览器不支持音频标签。
        </audio>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载音频预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'pdf':
      return `<div class="media-preview">
        <p><strong>📄 PDF文档预览</strong></p>
        <iframe src="${fullUrl}" style="width: 100%; height: 400px; border: 1px solid #ddd;" 
                onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        </iframe>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载PDF预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    default:
      return ''
  }
}

/**
 * 下载HTTP原始报文为文件
 * @param request 请求对象
 * @param includeResponse 是否包含响应（默认true）
 * @param filename 文件名（可选）
 */
export function downloadHttpRaw(request: RequestItem, includeResponse: boolean = true, filename?: string): void {
  try {
    let content: string
    
    if (includeResponse) {
      content = formatFullHttpTransaction(request)
    } else {
      content = formatHttpRequest(request)
    }
    
    // 生成文件名
    const defaultFilename = `http_${request.method}_${request.host.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.txt`
    const finalFilename = filename || defaultFilename
    
    // 创建Blob并下载
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    
    const a = document.createElement('a')
    a.href = url
    a.download = finalFilename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    
    // 清理URL对象
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('下载HTTP原始报文失败:', error)
    throw new Error('下载失败')
  }
}