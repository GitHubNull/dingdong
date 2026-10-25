/**
 * 请求字段值获取辅助函数
 * 处理17个字段的值提取和格式化
 */

import type { RequestItem } from '../../../services/api'
import { formatTime, formatFileSize, getSimplifiedContentType } from '../../../utils/request-utils'

export function getFieldValue(request: RequestItem, field: string, index?: number): string | number {
  // 现在后端返回英文字段名，直接访问即可
  const directValue = request?.[field as keyof RequestItem]
  if (directValue !== undefined && directValue !== null) {
    // 对布尔值进行中文转换
    if (typeof directValue === 'boolean') {
      return directValue ? '是' : '否'
    }
    // 对时间进行格式化
    if (field.includes('Time') || field.includes('dateTime')) {
      if (typeof directValue === 'string' || typeof directValue === 'number' || directValue instanceof Date) {
        return formatTime(new Date(directValue), field.includes('date') ? 'datetime' : 'time')
      }
      return String(directValue)
    }
    // 对大小进行格式化
    if (field === 'responseLength') {
      return formatFileSize(Number(directValue))
    }
    if (typeof directValue === 'string' || typeof directValue === 'number') {
      return directValue
    }
    return String(directValue)
  }

  switch (field) {
    case 'index':
      return (index || 0) + 1
    
    case 'dataSequence':
      return request?.dataSequence || request?.id || 0
    
    case 'method':
      return request?.method || 'GET'
    
    case 'statusCode':
      return request?.statusCode || 0
    
    case 'host':
      return request?.host || '-'
    
    case 'targetPort':
      return getPort(request)
    
    case 'url':
      return request?.url || request?.path || '-'
    
    case 'dateTime':
      return formatTime(request?.dateTime || request?.timestamp, 'datetime')
    
    case 'responseLength':
      return formatFileSize(getResponseLength(request))
    
    case 'contentType':
      return getSimplifiedContentType(getContentType(request))
    
    case 'hasParams':
      return request?.hasParams ? '是' : '否'
    
    case 'fileExtension':
      return getFileExtension(request)
    
    case 'isModified':
      return request?.isModified ? '是' : '否'
    
    case 'startTime':
      return formatTime(getStartTime(request), 'time')
    
    case 'endTime':
      return formatTime(getEndTime(request), 'time')
    
    case 'note':
      return request?.note || ''
    
    case 'ipAddress':
      return request?.ipAddress || '-'
    
    case 'isTLS':
      return request?.isTLS ? '是' : '否'
    
    case 'colorMark':
      return request?.colorMark || '-'

    case 'cookies':
      // RequestItem 无独立 cookies 字段，从 Cookie 请求头提取
      return request?.headers?.['cookie'] || request?.headers?.['Cookie'] || '-'

    case 'listenPort':
      return request?.listenPort || 8888
      
    case 'pageTitle':
      return request?.pageTitle || '-'
    
    default:
      return '-'
  }
}

// 辅助函数
function getPort(request: RequestItem): number {
  if (request?.targetPort) return request?.targetPort
  if (request?.host?.includes(':')) {
    const port = request?.host.split(':')[1]
    return parseInt(port) || 80
  }
  return request?.url?.startsWith('https') ? 443 : 80
}

function getResponseLength(request: RequestItem): number {
  if (request?.responseSize) return request?.responseSize
  if (request?.responseBody) {
    return typeof request?.responseBody === 'string' 
      ? new TextEncoder().encode(request?.responseBody).length 
      : 0
  }
  return 0
}

function getContentType(request: RequestItem): string {
  return request?.responseHeaders?.['content-type'] || 
         request?.responseHeaders?.['Content-Type'] || 
         'text/plain'
}

function getFileExtension(request: RequestItem): string {
  const path = request?.path || request?.url || ''
  const matches = path.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  return matches?.[1] || '-'
}

function getStartTime(request: RequestItem): string | Date {
  return request?.startTime || request?.timestamp || new Date()
}

function getEndTime(request: RequestItem): string | Date {
  return request?.endTime || new Date()
}