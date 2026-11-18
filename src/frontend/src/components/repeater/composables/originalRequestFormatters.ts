import { i18n } from '@/i18n'
import type { RequestItem } from '@/services/api'
import { hostWithTarget, requestTarget } from '@/utils/requestTarget'

/** 请求列表单元格展示与排序取值工具，纯函数。 */

export const getFullUrl = (request: RequestItem) => {
  return hostWithTarget(request)
}

export const getDisplayUrl = (request: RequestItem) => {
  const fullUrl = getFullUrl(request)
  return fullUrl.length > 60 ? fullUrl.substring(0, 60) + '...' : fullUrl
}

export const formatTime = (timestamp: Date | string) => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'

  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')

  return `${hours}:${minutes}:${seconds}`
}

export const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

export const getMethodClass = (method: string) => {
  if (!method) return 'method-unknown'
  return `method-${method.toLowerCase()}`
}

export const getStatusClass = (statusCode: number) => {
  if (!statusCode || statusCode === 0) return 'status-pending'
  if (statusCode >= 200 && statusCode < 300) return 'status-success'
  if (statusCode >= 300 && statusCode < 400) return 'status-redirect'
  if (statusCode >= 400 && statusCode < 500) return 'status-client-error'
  if (statusCode >= 500) return 'status-server-error'
  return 'status-unknown'
}

export const getCellTooltip = (request: RequestItem, columnKey: string) => {
  switch (columnKey) {
    case 'url':
      return getFullUrl(request)
    case 'method':
      return i18n.global.t('repeater.fmt.methodRequest', { method: request.method })
    case 'statusCode':
      return i18n.global.t('repeater.fmt.statusCode', { code: request.statusCode })
    case 'host':
      return request.host
    case 'path':
      return requestTarget(request)
    default:
      return ''
  }
}

export const getFieldValue = (request: RequestItem, key: string) => {
  const value = (request as any)[key]
  return value !== undefined && value !== null ? String(value) : '-'
}

export const getFieldValueForSort = (request: RequestItem, key: string): any => {
  switch (key) {
    case 'dataSequence':
      return request.sequence_number || 0
    case 'method':
      return request.method || ''
    case 'host':
      return request.host || ''
    case 'path':
      return requestTarget(request)
    case 'url':
      return getFullUrl(request)
    case 'statusCode':
      return request.statusCode || 0
    case 'timestamp':
      return request.timestamp || ''
    case 'responseTime':
      return request.responseTime || 0
    case 'requestSize':
      return request.requestSize || 0
    case 'responseSize':
      return request.responseSize || 0
    case 'contentType':
      return request.contentType || ''
    default:
      return (request as any)[key] || ''
  }
}
