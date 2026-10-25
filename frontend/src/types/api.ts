/**
 * API相关类型定义
 */

// 基础API响应类型
export interface ApiResponse<T = any> {
  data: T
  message?: string
  success: boolean
  error?: string
  timestamp?: string
}

// HTTP事务类型
export interface HttpTransaction {
  id: string | number
  method: string
  url: string
  host: string
  path: string
  statusCode?: number
  timestamp: Date | string
  headers?: Record<string, string | string[]>
  requestBody?: string | ArrayBuffer
  responseHeaders?: Record<string, string | string[]>
  responseBody?: string | ArrayBuffer
  duration?: number
  responseTime?: number
  size?: number
  error?: string
}

// 请求项类型（继承自HttpTransaction但添加了UI特定字段）
export interface RequestItem extends HttpTransaction {
  sequence_number?: number  // 后端数据库管理的全局序号
  
  // UI扩展字段
  requestSize?: number      // 请求大小（字节）
  responseSize?: number     // 响应大小（字节）
  userAgent?: string        // User-Agent
  contentType?: string      // Content-Type
  referer?: string          // Referer
  cookies?: string          // Cookie信息
  authorization?: string    // Authorization信息
  acceptLanguage?: string   // Accept-Language
  acceptEncoding?: string   // Accept-Encoding
  
  // 元数据字段
  notes?: string           // 用户备注
  tags?: string[]          // 标签
  color?: string           // 颜色标记
  starred?: boolean        // 是否收藏
  intercepted?: boolean    // 是否被拦截
  modified?: boolean       // 是否被修改
}

// 代理状态类型
export interface ProxyStatus {
  running: boolean
  port: number
  requestsCount: number
  totalSize: number
  errorCount: number
  uptime: number
  certificateStatus: 'valid' | 'invalid' | 'expired' | 'self-signed'
}

// 请求参数类型
export interface GetRequestsParams {
  limit?: number
  offset?: number
  search?: string
  method?: string
  host?: string
  statusCode?: number | string
  startTime?: Date | string
  endTime?: Date | string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

// 重放记录类型
export interface ReplayRecord {
  id: string
  originalRequestId: string
  timestamp: Date | string
  request: HttpTransaction
  response?: {
    statusCode: number
    headers: Record<string, string>
    body: string
    duration: number
  }
  status: 'pending' | 'success' | 'error' | 'timeout'
  error?: string
  modifications?: string[]
}

// WebSocket消息类型
export interface WebSocketMessage {
  type: 'request_captured' | 'proxy_status' | 'error' | 'ping' | 'pong'
  data?: any
  timestamp?: string
  id?: string
}

// 证书信息类型
export interface CertificateInfo {
  subject: string
  issuer: string
  validFrom: Date
  validTo: Date
  fingerprint: string
  serialNumber: string
  version: number
  algorithm: string
}

// 统计信息类型
export interface Statistics {
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  averageResponseTime: number
  totalTraffic: number
  methodStats: Record<string, number>
  statusCodeStats: Record<string, number>
  hostStats: Record<string, number>
  timeRange: {
    start: Date
    end: Date
  }
}