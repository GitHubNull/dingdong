import type { RequestItem } from '../services/api'
import { formatRequestUrl } from '../utils/request-utils'
import type { SortConfig } from './requestFilterTypes'
import { getRequestTotalSize } from './requestFilterUtils'

export function sortRequests(requests: RequestItem[], sortConfig: SortConfig): RequestItem[] {
  const result = [...requests]
  const { column, direction } = sortConfig
  result.sort((a, b) => {
    let aValue: any
    let bValue: any
    
    switch (column) {
      case 'timestamp':
        aValue = new Date(a.timestamp).getTime()
        bValue = new Date(b.timestamp).getTime()
        break
      case 'method':
        aValue = a.method || ''
        bValue = b.method || ''
        break
      case 'source':
        aValue = a.source || 'proxy'
        bValue = b.source || 'proxy'
        break
      case 'url':
        aValue = formatRequestUrl(a, 1000)
        bValue = formatRequestUrl(b, 1000)
        break
      case 'statusCode':
        aValue = a.statusCode || 0
        bValue = b.statusCode || 0
        break
      case 'responseTime':
        aValue = a.duration || 0
        bValue = b.duration || 0
        break
      case 'size':
        aValue = getRequestTotalSize(a)
        bValue = getRequestTotalSize(b)
        break
      case 'dataSequence':
        aValue = a.sequence_number || a.id || 0
        bValue = b.sequence_number || b.id || 0
        break
      case 'index':
        // 显示序号排序实际上是按时间戳排序
        aValue = new Date(a.timestamp).getTime()
        bValue = new Date(b.timestamp).getTime()
        break
      case 'host':
        aValue = a.host || ''
        bValue = b.host || ''
        break
      case 'port':
        aValue = getPortForSort(a)
        bValue = getPortForSort(b)
        break
      case 'dateTime':
        aValue = new Date(a.timestamp).getTime()
        bValue = new Date(b.timestamp).getTime()
        break
      case 'responseLength':
        aValue = getResponseLengthForSort(a)
        bValue = getResponseLengthForSort(b)
        break
      case 'contentType':
        aValue = getContentTypeForSort(a)
        bValue = getContentTypeForSort(b)
        break
      case 'hasParams':
        aValue = hasParametersForSort(a) ? 1 : 0
        bValue = hasParametersForSort(b) ? 1 : 0
        break
      case 'fileExtension':
        aValue = getFileExtensionForSort(a)
        bValue = getFileExtensionForSort(b)
        break
      case 'isModified':
        aValue = (a.isModified || false) ? 1 : 0
        bValue = (b.isModified || false) ? 1 : 0
        break
      case 'startTime':
        aValue = getStartTimeForSort(a)
        bValue = getStartTimeForSort(b)
        break
      case 'endTime':
        aValue = getEndTimeForSort(a)
        bValue = getEndTimeForSort(b)
        break
      case 'notes':
        aValue = a.notes || ''
        bValue = b.notes || ''
        break
      case 'ipAddress':
        aValue = getIpAddressForSort(a)
        bValue = getIpAddressForSort(b)
        break
      case 'isTLS':
        aValue = isTLSForSort(a) ? 1 : 0
        bValue = isTLSForSort(b) ? 1 : 0
        break
      default:
        aValue = a[column as keyof RequestItem] || ''
        bValue = b[column as keyof RequestItem] || ''
    }
    
    if (aValue < bValue) return direction === 'asc' ? -1 : 1
    if (aValue > bValue) return direction === 'asc' ? 1 : -1
    return 0
  })
  return result
}

// 排序辅助函数
function getPortForSort(request: RequestItem): number {
  // 从URL中提取端口号
  if (request.url) {
    const urlMatch = request.url.match(/:([0-9]+)/)
    if (urlMatch) return parseInt(urlMatch[1], 10)
  }
  
  // 从host中提取端口号
  if (request.host) {
    const hostMatch = request.host.match(/:([0-9]+)/)
    if (hostMatch) return parseInt(hostMatch[1], 10)
  }
  
  // 默认端口号 (HTTP=80, HTTPS=443)
  const isHttps = request.url?.startsWith('https://') || request.host?.startsWith('https://')
  return isHttps ? 443 : 80
}

function getResponseLengthForSort(request: RequestItem): number {
  if (request.responseHeaders) {
    const contentLength = request.responseHeaders['content-length']
    if (contentLength) {
      const length = parseInt(String(contentLength), 10)
      if (!isNaN(length)) return length
    }
  }
  
  // 如果没有content-length头，计算响应体大小
  if (request.responseBody) {
    return typeof request.responseBody === 'string' 
      ? new TextEncoder().encode(request.responseBody).length 
      : 0
  }
  
  return 0
}

function getContentTypeForSort(request: RequestItem): string {
  // 优先使用响应的Content-Type
  if (request.responseHeaders?.['content-type']) {
    return String(request.responseHeaders['content-type']).toLowerCase()
  }
  
  // 其次使用请求的Content-Type
  if (request.headers?.['content-type']) {
    return String(request.headers['content-type']).toLowerCase()
  }
  
  return ''
}

function hasParametersForSort(request: RequestItem): boolean {
  // 检查URL中是否有查询参数
  if (request.url && request.url.includes('?')) {
    return true
  }
  
  if (request.path && request.path.includes('?')) {
    return true
  }
  
  // 检查POST请求体是否有参数
  if (request.requestBody && typeof request.requestBody === 'string') {
    // 检查是否为表单数据
    const contentType = request.headers?.['content-type']
    if (contentType && String(contentType).includes('application/x-www-form-urlencoded')) {
      return request.requestBody.includes('=') || request.requestBody.includes('&')
    }
  }
  
  return false
}

function getFileExtensionForSort(request: RequestItem): string {
  const path = request.path || request.url || ''
  const match = path.match(/\.([a-zA-Z0-9]+)(?:[?#]|$)/)
  return match ? match[1].toLowerCase() : ''
}

function getStartTimeForSort(request: RequestItem): number {
  // 请求开始时间，通常就是timestamp
  return new Date(request.timestamp).getTime()
}

function getEndTimeForSort(request: RequestItem): number {
  // 请求结束时间 = 开始时间 + 持续时间
  const startTime = new Date(request.timestamp).getTime()
  const duration = request.duration || 0
  return startTime + duration
}

function getIpAddressForSort(request: RequestItem): string {
  // 尝试从请求头中获取IP地址
  if (request.headers) {
    const xForwardedFor = request.headers['x-forwarded-for']
    if (xForwardedFor) {
      const ip = String(xForwardedFor).split(',')[0].trim()
      if (ip) return ip
    }
    
    const xRealIp = request.headers['x-real-ip']
    if (xRealIp) {
      return String(xRealIp).trim()
    }
  }
  
  // 从host中提取IP地址
  if (request.host) {
    const ipMatch = request.host.match(/([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})/)
    if (ipMatch) return ipMatch[1]
  }
  
  return ''
}

function isTLSForSort(request: RequestItem): boolean {
  // 检查是否为HTTPS请求 - 添加类型安全检查
  if (request.url && typeof request.url === 'string') {
    return request.url.startsWith('https://')
  }
  
  if (request.host && typeof request.host === 'string') {
    return request.host.startsWith('https://')
  }
  
  // 检查端口号
  const port = getPortForSort(request)
  return port === 443
}
