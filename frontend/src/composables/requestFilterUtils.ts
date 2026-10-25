import type { RequestItem } from '../services/api'
import { formatRequestUrl } from '../utils/request-utils'
import type { FilterConfig } from './requestFilterTypes'

export function filterRequests(requests: RequestItem[], filters: FilterConfig): RequestItem[] {
  let result = [...requests]
  
  // 搜索过滤
  if (filters.search.trim()) {
    const searchTerm = filters.search.toLowerCase().trim()
    result = result.filter(request => {
      const url = formatRequestUrl(request, 1000).toLowerCase()
      const method = request.method?.toLowerCase() || ''
      const host = request.host?.toLowerCase() || ''
      const path = request.path?.toLowerCase() || ''
      
      return url.includes(searchTerm) || 
             method.includes(searchTerm) || 
             host.includes(searchTerm) || 
             path.includes(searchTerm)
    })
  }
  
  // HTTP方法过滤
  if (filters.method) {
    result = result.filter(request => request.method === filters.method)
  }
  
  // 主机名过滤
  if (filters.host.trim()) {
    const hostTerm = filters.host.toLowerCase().trim()
    result = result.filter(request => {
      const host = request.host?.toLowerCase() || ''
      return host.includes(hostTerm)
    })
  }
  
  // 状态码过滤
  if (filters.statusCode) {
    if (filters.statusCode.includes('-')) {
      // 状态码范围过滤，如 "200-299"
      const [min, max] = filters.statusCode.split('-').map(s => parseInt(s.trim()))
      result = result.filter(request => {
        const status = request.statusCode || 0
        return status >= min && status <= max
      })
    } else {
      // 精确状态码过滤
      const statusCode = parseInt(filters.statusCode)
      result = result.filter(request => request.statusCode === statusCode)
    }
  }
  
  // 内容类型过滤
  if (filters.contentType.trim()) {
    const contentTypeTerm = filters.contentType.toLowerCase().trim()
    result = result.filter(request => {
      const requestContentType = request.headers?.['content-type']?.toString().toLowerCase() || ''
      const responseContentType = request.responseHeaders?.['content-type']?.toString().toLowerCase() || ''
      return requestContentType.includes(contentTypeTerm) || responseContentType.includes(contentTypeTerm)
    })
  }
  
  // 时间范围过滤
  if (filters.timeRange?.start || filters.timeRange?.end) {
    result = result.filter(request => {
      const timestamp = new Date(request.timestamp).getTime()
      const start = filters.timeRange?.start?.getTime()
      const end = filters.timeRange?.end?.getTime()
      
      if (start && timestamp < start) return false
      if (end && timestamp > end) return false
      return true
    })
  }
  
  // 大小范围过滤
  if (filters.sizeRange?.min !== undefined || filters.sizeRange?.max !== undefined) {
    result = result.filter(request => {
      // 这里需要计算请求的总大小
      const size = getRequestTotalSize(request)
      
      if (filters.sizeRange?.min !== undefined && size < filters.sizeRange.min) return false
      if (filters.sizeRange?.max !== undefined && size > filters.sizeRange.max) return false
      return true
    })
  }
  
  return result
}

export function getRequestTotalSize(request: RequestItem): number {
  let size = 0
  
  // 请求头大小
  if (request.headers) {
    Object.entries(request.headers).forEach(([key, value]) => {
      size += key.length + String(value).length + 4
    })
  }
  
  // 请求体大小
  if (request.requestBody) {
    size += typeof request.requestBody === 'string' 
      ? new TextEncoder().encode(request.requestBody).length 
      : 0
  }
  
  // 响应头大小
  if (request.responseHeaders) {
    Object.entries(request.responseHeaders).forEach(([key, value]) => {
      size += key.length + String(value).length + 4
    })
  }
  
  // 响应体大小
  if (request.responseBody) {
    size += typeof request.responseBody === 'string'
      ? new TextEncoder().encode(request.responseBody).length
      : 0
  }
  
  return size
}
