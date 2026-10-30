export interface RequestItem {
  id: number | string
  sequence_number?: number
  dataSequence: number
  method: string
  host: string
  targetPort: number
  url: string
  path?: string
  statusCode: number
  dateTime: Date
  responseLength: number
  contentType: string
  hasParams: boolean
  isModified: boolean
  isTLS: boolean
  fileExtension?: string
  userAgent?: string
  ipAddress?: string
  note?: string
  startTime?: Date
  endTime?: Date
  pageTitle?: string
  referrer?: string
  listenPort?: number
  colorMark?: string
  timestamp: Date
  duration: number
  responseTime?: number
  body?: string | object
  headers?: Record<string, string>
  responseHeaders?: Record<string, string>
  requestBody?: string
  responseBody?: string
  color?: string
  requestSize?: number
  responseSize?: number
  marked?: boolean
  comment?: string
  intercepted?: boolean
  notes?: string
}

export interface ModifiedRequest {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string
}

export interface ModifiedResponse {
  statusCode?: number
  headers?: Record<string, string>
  body?: string
}

export interface InterceptRule {
  id: string
  enabled: boolean
  name: string
  pattern: string
  condition: 'url' | 'method' | 'header' | 'body'
  action: 'forward' | 'drop' | 'modify'
}

export interface InterceptedRequestRaw {
  id: string
  timestamp: string
  method: string
  url: string
  headers: Record<string, string>
  body: string
  is_modified: boolean
  modified_request?: ModifiedRequest
  modified_response?: ModifiedResponse
}

export interface InterceptAction {
  action: string
  modified_request?: ModifiedRequest
  modified_response?: ModifiedResponse
}

export interface ProxyListenerConfig {
  host: string
  port: number
}

export interface ProxyListenerStatus {
  host: string
  port: number
  running: boolean
}

export interface ProxyStatus {
  running: boolean
  port: number
  captureCount: number
  startTime?: string | null
  listeners: ProxyListenerStatus[]
}

export interface FileFilter {
  name: string
  extensions: string[]
}

export interface SystemStats {
  memoryUsage: string
  runtime: string
  captureCount: number
}

export interface Statistics {
  totalRequests: number
  successRate: number
  avgResponseTime: number
  totalBytes: number
  memoryUsage: string | number
}
