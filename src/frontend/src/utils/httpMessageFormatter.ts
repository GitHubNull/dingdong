import type { RequestItem } from '@/services/api'
import { i18n } from '@/i18n'

export interface HttpMessage {
  rawMessage: string
  headers: string
  body?: string
}

export class HttpMessageFormatter {
  // 格式化HTTP请求报文
  static formatRequest(request: RequestItem): HttpMessage {
    const lines: string[] = []
    
    // 请求行
    lines.push(`${request.method} ${request.path} HTTP/1.1`)
    lines.push(`Host: ${request.host}`)
    
    // 请求头
    if (request.headers) {
      Object.entries(request.headers).forEach(([key, value]) => {
        lines.push(`${key}: ${value}`)
      })
    }
    
    // 空行分隔头部和体
    lines.push('')
    
    // 请求体
    const body = request.requestBody || ''
    if (body) {
      lines.push(body)
    }
    
    const rawMessage = lines.join('\r\n')
    const headers = lines.slice(0, lines.indexOf('')).join('\r\n')
    
    return {
      rawMessage,
      headers,
      body
    }
  }
  
  // 格式化HTTP响应报文
  static formatResponse(request: RequestItem): HttpMessage {
    const lines: string[] = []
    
    // 状态行 - 处理状态码为0的情况（表示还没有响应）
    if (request.statusCode === 0) {
      lines.push(i18n.global.t('request.raw.waitingResponse'))
      console.log(`请求 ${request.id} 状态码为0，显示等待响应`, {
        id: request.id,
        method: request.method,
        statusCode: request.statusCode,
        hasResponseBody: !!request.responseBody
      })
    } else {
      const statusText = HttpMessageFormatter.getStatusText(request.statusCode)
      lines.push(`HTTP/1.1 ${request.statusCode} ${statusText}`)
    }
    
    // 响应头 - 只在有实际响应时显示
    if (request.statusCode !== 0) {
      const responseHeaders = {
        'Content-Type': 'application/json',
        'Content-Length': (request.responseBody || '').length.toString(),
        'Date': new Date(request.timestamp).toUTCString(),
        'Server': 'nginx/1.18.0',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      }
      
      Object.entries(responseHeaders).forEach(([key, value]) => {
        lines.push(`${key}: ${value}`)
      })
    }
    
    // 空行分隔头部和体 - 只在有实际响应时添加
    if (request.statusCode !== 0) {
      lines.push('')
      
      // 响应体
      const body = request.responseBody || ''
      if (body) {
        lines.push(body)
      }
    }
    
    const rawMessage = lines.join('\r\n')
    const emptyLineIndex = lines.indexOf('')
    const headers = emptyLineIndex >= 0 ? lines.slice(0, emptyLineIndex).join('\r\n') : lines.join('\r\n')
    
    return {
      rawMessage,
      headers,
      body: request.responseBody || ''
    }
  }
  
  // 获取状态码对应的文本
  private static getStatusText(statusCode: number): string {
    const statusTexts: Record<number, string> = {
      200: 'OK',
      201: 'Created',
      204: 'No Content',
      400: 'Bad Request',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'Not Found',
      405: 'Method Not Allowed',
      500: 'Internal Server Error',
      502: 'Bad Gateway',
      503: 'Service Unavailable'
    }
    
    return statusTexts[statusCode] || 'Unknown'
  }
}