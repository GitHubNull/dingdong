/**
 * 请求过滤逻辑组合式函数
 * 提供搜索、过滤、排序等功能
 */

import { ref, computed, reactive, watch, type Ref } from 'vue'
import type { RequestItem } from '../services/api'
import { formatRequestUrl } from '../utils/request-utils'

export interface FilterConfig {
  /** 搜索关键字 */
  search: string
  /** HTTP方法过滤 */
  method: string
  /** 主机名过滤 */
  host: string
  /** 状态码过滤 */
  statusCode: string
  /** 时间范围过滤 */
  timeRange?: {
    start?: Date
    end?: Date
  }
  /** 大小范围过滤 */
  sizeRange?: {
    min?: number
    max?: number
  }
  /** 内容类型过滤 */
  contentType: string
}

export interface SortConfig {
  /** 排序字段 */
  column: string
  /** 排序方向 */
  direction: 'asc' | 'desc'
}

export interface UseRequestFilteringOptions {
  /** 初始过滤配置 */
  initialFilters?: Partial<FilterConfig>
  /** 初始排序配置 */
  initialSort?: SortConfig
  /** 过滤变化回调 */
  onFilterChange?: (filters: FilterConfig, filteredCount: number) => void
  /** 排序变化回调 */
  onSortChange?: (sort: SortConfig) => void
}

export function useRequestFiltering(
  requests: Ref<RequestItem[]>,
  options: UseRequestFilteringOptions = {}
) {
  const {
    initialFilters = {},
    initialSort = { column: 'timestamp', direction: 'desc' },
    onFilterChange,
    onSortChange
  } = options
  
  // 过滤器状态
  const filters = reactive<FilterConfig>({
    search: '',
    method: '',
    host: '',
    statusCode: '',
    contentType: '',
    ...initialFilters
  })
  
  // 排序状态
  const sortConfig = ref<SortConfig>(initialSort)
  
  // 应用过滤器
  const filteredRequests = computed(() => {
    let result = [...requests.value]
    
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
  })
  
  // 应用排序
  const sortedAndFilteredRequests = computed(() => {
    const result = [...filteredRequests.value]
    const { column, direction } = sortConfig.value
    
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
  })
  
  // 获取请求总大小的辅助函数
  function getRequestTotalSize(request: RequestItem): number {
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
  
  // 排序处理
  const handleSort = (column: string) => {
    if (sortConfig.value.column === column) {
      // 切换排序方向
      sortConfig.value.direction = sortConfig.value.direction === 'asc' ? 'desc' : 'asc'
    } else {
      // 新列，默认降序
      sortConfig.value.column = column
      sortConfig.value.direction = 'desc'
    }
    
    onSortChange?.(sortConfig.value)
  }
  
  // 获取排序图标类名
  const getSortIconClass = (column: string) => {
    if (sortConfig.value.column !== column) {
      return 'fas fa-sort'
    }
    return sortConfig.value.direction === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'
  }
  
  // 重置过滤器
  const resetFilters = () => {
    Object.assign(filters, {
      search: '',
      method: '',
      host: '',
      statusCode: '',
      contentType: '',
      timeRange: undefined,
      sizeRange: undefined
    })
  }
  
  // 应用预设过滤器
  const applyPresetFilter = (preset: Partial<FilterConfig>) => {
    Object.assign(filters, preset)
  }
  
  // 获取过滤统计信息
  const getFilterStats = () => {
    return {
      total: requests.value.length,
      filtered: filteredRequests.value.length,
      selected: 0 // 这个需要在组件中传入选中数量
    }
  }
  
  // 监听过滤器变化
  watch(
    () => ({ ...filters }),
    (newFilters) => {
      onFilterChange?.(newFilters, filteredRequests.value.length)
    },
    { deep: true }
  )
  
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
  
  return {
    // 状态
    filters,
    sortConfig,
    filteredRequests,
    sortedAndFilteredRequests,
    
    // 方法
    handleSort,
    getSortIconClass,
    resetFilters,
    applyPresetFilter,
    getFilterStats
  }
}