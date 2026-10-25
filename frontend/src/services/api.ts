// Wails API 服务 - 使用 Wails 运行时与 Go 后端通信
import type { HttpTransaction } from './api/types'
import { tauriApi as wailsApi } from './api/tauriApi'
import { logger } from '../utils/logger'

export interface RequestItem {
  id: number | string
  sequence_number?: number
  
  // 核心字段
  dataSequence: number
  method: string
  host: string
  targetPort: number
  url: string
  path?: string
  statusCode: number
  
  // 时间和大小字段
  dateTime: Date
  responseLength: number
  contentType: string
  hasParams: boolean
  
  // 布尔标志
  isModified: boolean
  isTLS: boolean
  
  // 可选字段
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
  
  // 向后兼容字段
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
  action: string // "forward", "drop", "forward_modified", "modify_response"
  modified_request?: ModifiedRequest
  modified_response?: ModifiedResponse
}

export interface ProxyStatus {
  running: boolean
  port: number
  captureCount: number
  startTime?: Date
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


// 将 unknown 错误安全转换为错误消息
function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

class ApiService {
  private connectionStatus = {
    connected: false,
    lastError: null as Error | null,
    reconnectAttempts: 0
  }

  constructor() {
    this.initializeWails()
  }

  private async initializeWails(): Promise<void> {
    try {
      logger.info('Initializing pure Wails communication')
      this.connectionStatus.connected = true
      this.connectionStatus.lastError = null
    } catch (error) {
      this.connectionStatus.connected = false
      this.connectionStatus.lastError = error as Error
      logger.error('Wails initialization failed', { error: toErrorMessage(error) })
    }
  }

  private ensureWailsConnection(): void {
    if (!this.connectionStatus.connected) {
      const error = new Error(`Wails连接不可用: ${this.connectionStatus.lastError?.message || 'Unknown Wails error'}`)
      logger.error('Wails connection check failed', { 
        lastError: this.connectionStatus.lastError?.message,
        reconnectAttempts: this.connectionStatus.reconnectAttempts 
      })
      throw error
    }
  }

  // 代理状态获取
  async getProxyStatus(): Promise<ProxyStatus> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting proxy status via Wails')
      const status = await wailsApi.getProxyStatus()
      
      return {
        running: status.running || false,
        port: status.port || 8888,
        captureCount: status.captureCount || 0,
        startTime: status.startTime
      }
    } catch (error) {
      const ipcError = new Error(`Wails代理状态获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get proxy status via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 启动代理
  async startProxy(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Starting proxy via Wails')
      const result = await wailsApi.startProxy()
      logger.info('Proxy started successfully via Wails', { result })
    } catch (error) {
      const ipcError = new Error(`Wails代理启动失败: ${toErrorMessage(error)}`)
      logger.error('Failed to start proxy via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 停止代理
  async stopProxy(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Stopping proxy via Wails')
      const result = await wailsApi.stopProxy()
      logger.info('Proxy stopped successfully via Wails', { result })
    } catch (error) {
      const ipcError = new Error(`Wails代理停止失败: ${toErrorMessage(error)}`)
      logger.error('Failed to stop proxy via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 获取请求列表 - 纯Wails实现
  async getRequests(params?: {
    limit?: number
    offset?: number
    method?: string
    search?: string
    project_id?: number
  }): Promise<RequestItem[]> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting requests via Wails', { params })
      const requests = await wailsApi.getRequests(
        params?.limit || 100,
        params?.offset || 0
      )
      
      if (!requests || !Array.isArray(requests)) {
        throw new Error('Wails返回的请求数据格式无效')
      }
      
      logger.info('Requests loaded successfully via Wails', { count: requests.length })
      return requests
    } catch (error) {
      const ipcError = new Error(`Wails请求列表获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get requests via Wails', { error: toErrorMessage(error), params })
      throw ipcError
    }
  }

  // 获取单个请求详情
  async getRequestDetail(id: number | string): Promise<RequestItem | null> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting request detail via Wails', { id })
      const request = await wailsApi.getRequest(String(id))
      
      if (!request) {
        logger.warn('Request not found via Wails', { id })
        return null
      }
      
      logger.debug('Request detail loaded successfully via Wails', { id })
      return request
    } catch (error) {
      const ipcError = new Error(`Wails请求详情获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get request detail via Wails', { error: toErrorMessage(error), id })
      throw ipcError
    }
  }

  // 清空所有请求
  async clearRequests(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Clearing all requests via Wails')
      await wailsApi.clearAllRequests()
      logger.info('All requests cleared successfully via Wails')
    } catch (error) {
      const ipcError = new Error(`Wails清空请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to clear requests via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 删除指定请求
  async deleteRequests(ids: (string | number)[]): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      const stringIds = ids.map(id => String(id))
      logger.info('Deleting requests via Wails', { count: stringIds.length })
      await wailsApi.deleteRequests(stringIds)
      logger.info('Requests deleted successfully via Wails', { count: stringIds.length })
    } catch (error) {
      const ipcError = new Error(`Wails删除请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to delete requests via Wails', { error: toErrorMessage(error), count: ids.length })
      throw ipcError
    }
  }

  // 发送到重放器
  async sendToRepeater(requests: RequestItem[]): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Sending requests to repeater via Wails', { count: requests.length })
      
      // 使用重放服务发送请求到重放器
      for (const request of requests) {
        await wailsApi.replayRequestWithConfig(request, {
          type: 'single',
          enableModifications: false
        })
      }
      
      logger.info('Requests sent to repeater successfully via Wails', { count: requests.length })
    } catch (error) {
      const ipcError = new Error(`Wails发送到重放器失败: ${toErrorMessage(error)}`)
      logger.error('Failed to send to repeater via Wails', { error: toErrorMessage(error), count: requests.length })
      throw ipcError
    }
  }

  // 重放请求
  async replayRequest(id: number | string): Promise<RequestItem> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Replaying request via Wails', { id })
      
      const request = await this.getRequestDetail(id)
      if (!request) {
        throw new Error(`Request with id ${id} not found`)
      }
      
      // 执行重放
      await wailsApi.replayRequestWithConfig(request, {
        type: 'single',
        enableModifications: false
      })
      
      logger.info('Request replayed successfully via Wails', { id })
      return request
    } catch (error) {
      const ipcError = new Error(`Wails重放请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to replay request via Wails', { error: toErrorMessage(error), id })
      throw ipcError
    }
  }

  // 拦截控制
  async toggleIntercept(enabled: boolean): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Toggling intercept via Wails', { enabled })
      
      if (enabled) {
        await wailsApi.enableIntercept()
      } else {
        await wailsApi.disableIntercept()
      }
      
      logger.info('Intercept toggled successfully via Wails', { enabled })
    } catch (error) {
      const ipcError = new Error(`Wails拦截切换失败: ${toErrorMessage(error)}`)
      logger.error('Failed to toggle intercept via Wails', { error: toErrorMessage(error), enabled })
      throw ipcError
    }
  }

  // 获取统计信息
  async getStatistics(): Promise<Statistics> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting statistics via Wails')
      const stats = await wailsApi.getStatistics()
      
      const result = {
        totalRequests: stats.totalRequests || 0,
        successRate: stats.successRate || 0,
        avgResponseTime: stats.avgResponseTime || 0,
        totalBytes: stats.totalBytes || 0,
        memoryUsage: stats.memoryUsage || '0MB'
      }
      
      logger.debug('Statistics loaded successfully via Wails', result)
      return result
    } catch (error) {
      const ipcError = new Error(`Wails统计信息获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get statistics via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 系统状态
  async getSystemStats(): Promise<SystemStats> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting system stats via Wails')
      const systemInfo = await wailsApi.getSystemInfo()
      
      const result = {
        memoryUsage: systemInfo.memoryUsage || '0MB',
        runtime: systemInfo.runtime || '0s',
        captureCount: systemInfo.captureCount || 0
      }
      
      logger.debug('System stats loaded successfully via Wails', result)
      return result
    } catch (error) {
      const ipcError = new Error(`Wails系统状态获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get system stats via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 获取拦截规则 - 组合现有Wails通信
  async getInterceptRules(): Promise<InterceptRule[]> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting intercept rules via Wails')
      // 复用现有的Wails通信机制
      const rules = await wailsApi.getInterceptRules()
      
      logger.info('Intercept rules loaded successfully via Wails', { count: rules.length })
      return rules
    } catch (error) {
      const ipcError = new Error(`Wails拦截规则获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get intercept rules via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 获取拦截队列 - 组合现有Wails通信
  async getInterceptQueue(): Promise<RequestItem[]> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting intercept queue via Wails')
      // 复用现有的Wails通信机制和错误处理
      const queue = await wailsApi.getInterceptQueue()
      
      if (!queue || !Array.isArray(queue)) {
        throw new Error('Wails返回的拦截队列数据格式无效')
      }
      
      logger.info('Intercept queue loaded successfully via Wails', { count: queue.length })
      return queue
    } catch (error) {
      const ipcError = new Error(`Wails拦截队列获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get intercept queue via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 拦截相关方法
  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting intercept status via Wails')
      const status = await wailsApi.getInterceptStatus()
      logger.debug('Intercept status loaded successfully via Wails', { status })
      return { enabled: status.enabled || false }
    } catch (error) {
      const ipcError = new Error(`Wails拦截状态获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get intercept status via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  async forwardInterceptedRequest(requestId: string): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Forwarding intercepted request via Wails', { requestId })
      await wailsApi.forwardInterceptedRequest(requestId)
      logger.info('Intercepted request forwarded successfully via Wails', { requestId })
    } catch (error) {
      const ipcError = new Error(`Wails转发拦截请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to forward intercepted request via Wails', { error: toErrorMessage(error), requestId })
      throw ipcError
    }
  }

  async dropInterceptedRequest(requestId: string): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Dropping intercepted request via Wails', { requestId })
      await wailsApi.dropInterceptedRequest(requestId)
      logger.info('Intercepted request dropped successfully via Wails', { requestId })
    } catch (error) {
      const ipcError = new Error(`Wails丢弃拦截请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to drop intercepted request via Wails', { error: toErrorMessage(error), requestId })
      throw ipcError
    }
  }

  async forwardAllInterceptedRequests(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Forwarding all intercepted requests via Wails')
      await wailsApi.forwardAllInterceptedRequests()
      logger.info('All intercepted requests forwarded successfully via Wails')
    } catch (error) {
      const ipcError = new Error(`Wails转发所有拦截请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to forward all intercepted requests via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  async dropAllInterceptedRequests(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Dropping all intercepted requests via Wails')
      await wailsApi.dropAllInterceptedRequests()
      logger.info('All intercepted requests dropped successfully via Wails')
    } catch (error) {
      const ipcError = new Error(`Wails丢弃所有拦截请求失败: ${toErrorMessage(error)}`)
      logger.error('Failed to drop all intercepted requests via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 重放历史相关方法
  async getReplayHistory(params?: { project_id?: number; limit?: number; offset?: number }): Promise<any[]> {
    this.ensureWailsConnection()
    
    try {
      logger.debug('Getting replay history via Wails', { params })
      const history = await wailsApi.getReplayHistory(params?.limit || 100, params?.offset || 0)
      
      if (!history || !Array.isArray(history)) {
        throw new Error('Wails返回的重放历史数据格式无效')
      }
      
      logger.info('Replay history loaded successfully via Wails', { count: history.length })
      return history
    } catch (error) {
      const ipcError = new Error(`Wails重放历史获取失败: ${toErrorMessage(error)}`)
      logger.error('Failed to get replay history via Wails', { error: toErrorMessage(error), params })
      throw ipcError
    }
  }

  async resetSequenceNumbers(): Promise<void> {
    this.ensureWailsConnection()
    
    try {
      logger.info('Resetting sequence numbers via Wails')
      await wailsApi.resetSequenceNumbers()
      logger.info('Sequence numbers reset successfully via Wails')
    } catch (error) {
      const ipcError = new Error(`Wails序列号重置失败: ${toErrorMessage(error)}`)
      logger.error('Failed to reset sequence numbers via Wails', { error: toErrorMessage(error) })
      throw ipcError
    }
  }

  // 获取Wails连接状态
  getWailsConnectionStatus() {
    return {
      connected: this.connectionStatus.connected,
      lastError: this.connectionStatus.lastError?.message || null,
      reconnectAttempts: this.connectionStatus.reconnectAttempts
    }
  }

  // 手动重连Wails
  async reconnectWails(): Promise<void> {
    logger.info('Manual Wails reconnection requested')
    this.connectionStatus.reconnectAttempts++
    
    try {
      await this.initializeWails()
      logger.info('Wails reconnection successful')
    } catch (error) {
      logger.error('Wails reconnection failed', { error: toErrorMessage(error) })
      throw new Error(`Wails重连失败: ${toErrorMessage(error)}`)
    }
  }
}

// 创建单例实例
export const apiService = new ApiService()

// 导出类型转换函数
export function convertTransactionToRequestItem(transaction: HttpTransaction): RequestItem {
  const requestPath = transaction.request.path || ''
  return {
    id: transaction.id,
    dataSequence: transaction.id as number,
    method: transaction.request.method,
    host: transaction.request.host,
    targetPort: 80,
    url: requestPath,
    path: requestPath,
    statusCode: transaction.response?.statusCode || 0,
    dateTime: transaction.timestamp,
    responseLength: transaction.response?.body?.length || 0,
    contentType: transaction.response?.headers?.['content-type'] || 'unknown',
    hasParams: requestPath.includes('?'),
    isModified: false,
    isTLS: requestPath.startsWith('https://'),
    timestamp: transaction.timestamp,
    duration: transaction.duration,
    headers: transaction.request.headers,
    responseHeaders: transaction.response?.headers,
    requestBody: transaction.request.body,
    responseBody: transaction.response?.body
  }
}