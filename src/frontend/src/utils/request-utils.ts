/**
 * 请求处理工具函数库
 * 提供请求数据格式化、验证等功能
 */

import type { RequestItem } from '../services/api'
import { i18n } from '@/i18n'
import { absoluteUrl, hostWithTarget } from './requestTarget'

/**
 * 格式化请求URL显示
 * @param request 请求对象
 * @param maxLength 最大显示长度，默认60
 * @returns 格式化后的URL字符串
 */
export function formatRequestUrl(request: RequestItem, maxLength: number = 60): string {
  if (!request.url && !request.host && !request.path) {
    return '-'
  }

  const fullUrl = hostWithTarget(request)
  return fullUrl.length > maxLength ? `${fullUrl.substring(0, maxLength)}...` : fullUrl
}

/**
 * 获取完整URL
 * @param request 请求对象
 * @returns 完整URL字符串
 */
export function getFullUrl(request: RequestItem): string {
  if (!request.url && !request.host && !request.path) return '-'
  return absoluteUrl(request)
}

/**
 * 计算请求大小（字节）
 * @param request 请求对象
 * @returns 请求大小（字节）
 */
export function getRequestSize(request: RequestItem): number {
  let size = 0
  
  // Headers size
  if (request.headers) {
    Object.entries(request.headers).forEach(([key, value]) => {
      size += key.length + (Array.isArray(value) ? value.join(',').length : String(value).length) + 4 // +4 for ": " and "\r\n"
    })
  }
  
  // Body size
  if (request.requestBody) {
    if (typeof request.requestBody === 'string') {
      size += new TextEncoder().encode(request.requestBody).length
    }
  }
  
  return size
}

/**
 * 计算响应大小（字节）
 * @param request 请求对象（包含响应数据）
 * @returns 响应大小（字节）
 */
export function getResponseSize(request: RequestItem): number {
  let size = 0
  
  // Response headers size
  if (request.responseHeaders) {
    Object.entries(request.responseHeaders).forEach(([key, value]) => {
      size += key.length + (Array.isArray(value) ? value.join(',').length : String(value).length) + 4
    })
  }
  
  // Response body size
  if (request.responseBody) {
    if (typeof request.responseBody === 'string') {
      size += new TextEncoder().encode(request.responseBody).length
    }
  }
  
  return size
}

/**
 * 格式化文件大小显示
 * @param bytes 字节数
 * @returns 格式化后的大小字符串
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  
  const units = ['B', 'KB', 'MB', 'GB']
  const k = 1024
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`
}

/**
 * 获取HTTP方法对应的CSS类名
 * @param method HTTP方法
 * @returns CSS类名
 */
export function getMethodClass(method: string): string {
  if (!method) return 'method-unknown'
  return `method-${method.toLowerCase()}`
}

/**
 * 获取状态码对应的CSS类名
 * @param statusCode HTTP状态码
 * @returns CSS类名
 */
export function getStatusClass(statusCode: number): string {
  if (!statusCode || statusCode === 0) return 'status-pending'
  if (statusCode >= 200 && statusCode < 300) return 'status-success'
  if (statusCode >= 300 && statusCode < 400) return 'status-redirect'
  if (statusCode >= 400 && statusCode < 500) return 'status-client-error'
  if (statusCode >= 500) return 'status-server-error'
  return 'status-unknown'
}

/**
 * 获取内容类型的简化显示
 * @param contentType Content-Type头值
 * @returns 简化的内容类型
 */
export function getSimplifiedContentType(contentType: string): string {
  if (!contentType) return '-'
  
  const typeMap: Record<string, string> = {
    'application/json': 'JSON',
    'application/xml': 'XML',
    'text/html': 'HTML',
    'text/plain': 'Text',
    'application/x-www-form-urlencoded': 'Form',
    'multipart/form-data': 'Form Data',
    'application/javascript': 'JS',
    'text/css': 'CSS',
    'image/': 'Image',
    'video/': 'Video',
    'audio/': 'Audio'
  }
  
  for (const [type, label] of Object.entries(typeMap)) {
    if (contentType.toLowerCase().includes(type)) {
      return label
    }
  }
  
  return contentType.split(';')[0] || contentType
}

/**
 * 格式化时间戳显示
 * @param timestamp 时间戳
 * @param format 格式类型: 'time' | 'datetime' | 'relative'
 * @returns 格式化后的时间字符串
 */
export function formatTime(timestamp: Date | string, format: 'time' | 'datetime' | 'relative' = 'time'): string {
  if (!timestamp) return '-'
  
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'
  
  switch (format) {
    case 'time':
      return date.toLocaleTimeString('zh-CN', { 
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    
    case 'datetime':
      return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
    
    case 'relative': {
      const now = new Date()
      const diff = now.getTime() - date.getTime()
      const seconds = Math.floor(diff / 1000)
      const minutes = Math.floor(seconds / 60)
      const hours = Math.floor(minutes / 60)
      const days = Math.floor(hours / 24)
      
      if (days > 0) return i18n.global.t('common.timeAgo.days', { n: days })
      if (hours > 0) return i18n.global.t('common.timeAgo.hours', { n: hours })
      if (minutes > 0) return i18n.global.t('common.timeAgo.minutes', { n: minutes })
      if (seconds > 0) return i18n.global.t('common.timeAgo.seconds', { n: seconds })
      return i18n.global.t('common.timeAgo.justNow')
    }
    
    default:
      return date.toISOString()
  }
}

/**
 * 验证请求对象
 * @param request 请求对象
 * @returns 验证结果
 */
export function validateRequest(request: RequestItem): boolean {
  if (!request) return false
  if (!request.method) return false
  if (!request.url && !request.host && !request.path) return false
  return true
}

/**
 * 清理请求数据（移除敏感信息）
 * @param request 请求对象
 * @returns 清理后的请求对象
 */
export function sanitizeRequest(request: RequestItem): RequestItem {
  const cleaned = { ...request }
  
  // 移除可能包含敏感信息的头部
  const sensitiveHeaders = ['authorization', 'cookie', 'x-api-key', 'x-auth-token']
  
  if (cleaned.headers) {
    const cleanedHeaders = { ...cleaned.headers }
    sensitiveHeaders.forEach(header => {
      Object.keys(cleanedHeaders).forEach(key => {
        if (key.toLowerCase() === header) {
          cleanedHeaders[key] = '[REDACTED]'
        }
      })
    })
    cleaned.headers = cleanedHeaders
  }
  
  if (cleaned.responseHeaders) {
    const cleanedResponseHeaders = { ...cleaned.responseHeaders }
    sensitiveHeaders.forEach(header => {
      Object.keys(cleanedResponseHeaders).forEach(key => {
        if (key.toLowerCase() === header) {
          cleanedResponseHeaders[key] = '[REDACTED]'
        }
      })
    })
    cleaned.responseHeaders = cleanedResponseHeaders
  }
  
  return cleaned
}

/**
 * 生成cURL命令
 * @param request 请求对象
 * @returns cURL命令字符串
 */
export function generateCurlCommand(request: RequestItem): string {
  const parts = ['curl']
  
  // Method
  if (request.method && request.method !== 'GET') {
    parts.push(`-X ${request.method}`)
  }
  
  // Headers
  if (request.headers) {
    Object.entries(request.headers).forEach(([key, value]) => {
      const headerValue = Array.isArray(value) ? value.join(',') : String(value)
      parts.push(`-H "${key}: ${headerValue}"`)
    })
  }
  
  // Body
  if (request.requestBody && typeof request.requestBody === 'string') {
    parts.push(`-d '${request.requestBody.replace(/'/g, "\\'")}'`)
  }
  
  // URL
  const url = getFullUrl(request)
  parts.push(`"${url}"`)
  
  return parts.join(' ')
}