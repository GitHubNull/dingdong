// HTTP请求响应相关类型定义

// 从全局类型中重新导出 RequestItem
export type { RequestItem } from '../../types/api'

export interface HttpHeaders {
  [key: string]: string
}

export interface HttpRequest {
  id: string | number
  
  // 20-field enhanced request structure (aligned with backend models)
  // 核心字段 - 必选字段
  dataSequence: number          // 数据序号，对应后端 data_sequence
  method: string                // 请求方法
  host: string                  // 主机名
  port: number                  // 端口号
  url: string                   // URL路径
  statusCode: number            // 状态码，对应后端 status_code
  
  // 紧凑宽度字段
  dateTime: Date                // 日期时间，对应后端 date_time
  responseLength: number        // 响应长度，对应后端 response_length
  contentType: string           // 内容类型
  hasParams: boolean            // 是否有参数
  
  // 标准宽度字段
  isModified: boolean           // 是否被修改过
  isTLS: boolean                // 安全连接(HTTPS)
  fileExtension?: string        // 文件后缀
  userAgent?: string            // User-Agent
  
  // 扩展宽度字段
  ipAddress?: string            // IP地址
  note?: string                 // 备注
  startTime?: Date              // 开始时间
  endTime?: Date                // 结束时间
  
  // 完整宽度字段
  pageTitle?: string            // 页面标题
  referrer?: string             // 引用页面
  
  // 向后兼容字段
  path?: string                 // URL路径 (向后兼容)
  headers: HttpHeaders
  body?: string
  timestamp: Date               // 兼容旧的timestamp字段
  duration?: number             // 响应时间
  color?: string                // 颜色标记
}

export interface HttpResponse {
  id: string | number
  requestId: string | number
  statusCode: number
  statusText: string
  headers: HttpHeaders
  body?: string
  timestamp: Date
  duration: number
}

export interface HttpTransaction {
  id: string | number
  request: HttpRequest
  response?: HttpResponse
  timestamp: Date
  duration: number
  error?: string
}

// API请求参数类型
export interface GetRequestsParams {
  limit?: number
  offset?: number
  method?: string
  host?: string
  path?: string
  statusCode?: number
  search?: string
  startTime?: Date
  endTime?: Date
}

export interface ProxyConfig {
  enabled: boolean
  port: number
  httpsEnabled: boolean
  certificatePath?: string
  maxConnections?: number
  timeout?: number
}

export interface ProxyStats {
  running: boolean
  port: number
  totalRequests: number
  activeConnections: number
  totalBytes: number
  uptime: number
  requestsPerSecond: number
  avgResponseTime: number
}

// WebSocket消息类型
export enum WebSocketMessageType {
  REQUEST_CAPTURED = 'request_captured',
  RESPONSE_CAPTURED = 'response_captured',
  PROXY_STATUS = 'proxy_status',
  ERROR = 'error',
  PING = 'ping',
  PONG = 'pong'
}

export interface WebSocketMessage<T = any> {
  type: WebSocketMessageType
  data: T
  timestamp: Date
  id?: string
}

// 过滤器类型
export interface RequestFilter {
  methods?: string[]
  hosts?: string[]
  statusCodes?: number[]
  contentTypes?: string[]
  search?: string
  timeRange?: {
    start: Date
    end: Date
  }
}

// 重放相关类型
export interface ReplayConfig {
  requestId: string | number
  modifications?: {
    headers?: HttpHeaders
    body?: string
    url?: string
  }
  followRedirects?: boolean
  timeout?: number
}

export interface ReplayResult {
  success: boolean
  response?: HttpResponse
  error?: string
  duration: number
}

// 证书相关类型
export interface Certificate {
  id: string
  domain: string
  issuer: string
  subject: string
  validFrom: Date
  validTo: Date
  fingerprint: string
  algorithm: string
}

// 项目文件类型
export interface ProjectFile {
  version: string
  name: string
  description?: string
  createdAt: Date
  modifiedAt: Date
  requests: HttpTransaction[]
  config: {
    proxy: ProxyConfig
    filters: RequestFilter[]
  }
}

// 导出格式
export enum ExportFormat {
  JSON = 'json',
  HAR = 'har',
  CURL = 'curl',
  POSTMAN = 'postman'
}

export interface ExportOptions {
  format: ExportFormat
  includeResponses: boolean
  includeHeaders: boolean
  includeBodies: boolean
  requestIds?: (string | number)[]
}