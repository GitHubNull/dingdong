// IPC API Service - Unified API using communication adapters with status monitoring
import { CommunicationFactory } from './communicationFactory'
import type { CommunicationAdapter } from './communicationAdapter'
import type { RequestItem, InterceptRule } from '../api'
import { ipcStatusMonitor } from './ipcStatusMonitor'
import { logger } from '../../utils/logger'

export class IPCApiService {
  private adapter: CommunicationAdapter

  constructor() {
    try {
      // Use factory to create appropriate adapter based on environment
      logger.info('Initializing IPC API Service')
      this.adapter = CommunicationFactory.createAdapter()
      ipcStatusMonitor.setAdapter(this.adapter)
      this.initialize()
    } catch (error: any) {
      logger.fatal('Failed to create IPC adapter in constructor', { error: error?.message || String(error) })
      ipcStatusMonitor.reportOperationError(error || new Error(String(error)), 'constructor')
      throw error
    }
  }

  private async initialize(): Promise<void> {
    try {
      logger.debug('Initializing IPC connection')
      
      if (!this.adapter.isConnected()) {
        await this.adapter.connect()
      }
      
      ipcStatusMonitor.reportConnectionSuccess()
      logger.info('IPC API Service initialized successfully')
    } catch (error: any) {
      logger.error('Failed to initialize IPC communication adapter', { error: error?.message || String(error) })
      ipcStatusMonitor.reportOperationError(error || new Error(String(error)), 'initialize')
      throw new Error(`IPC初始化失败: ${error?.message || String(error)}`)
    }
  }

  // Ensure connection before API calls with enhanced error handling
  private async ensureConnection(): Promise<void> {
    try {
      if (!this.adapter.isConnected()) {
        logger.debug('Reconnecting IPC adapter')
        await this.adapter.connect()
        ipcStatusMonitor.reportConnectionSuccess()
      }
    } catch (error: any) {
      logger.error('Failed to ensure IPC connection', { error: error?.message || String(error) })
      ipcStatusMonitor.reportConnectionLost(error || new Error(String(error)))
      throw new Error(`IPC连接失败: ${error?.message || String(error)}`)
    }
  }

  // Enhanced API call wrapper with monitoring
  private async safeAPICall<T>(operation: string, apiCall: () => Promise<T>): Promise<T> {
    try {
      await this.ensureConnection()
      logger.debug(`Executing IPC operation: ${operation}`)
      
      const result = await apiCall()
      
      // 修复：检查结果是否为 undefined
      if (result === undefined) {
        logger.warn(`IPC operation returned undefined: ${operation}`)
      }
      
      ipcStatusMonitor.reportOperationSuccess(operation)
      logger.debug(`IPC operation completed: ${operation}`)
      
      return result
    } catch (error: any) {
      const errorMessage = error?.message || String(error) || '未知错误'
      logger.error(`IPC operation failed: ${operation}`, { error: errorMessage })
      ipcStatusMonitor.reportOperationError(error || new Error(errorMessage), operation)
      throw new Error(`IPC操作失败[${operation}]: ${errorMessage}`)
    }
  }

  // Proxy control methods - 使用safeAPICall包装
  async startProxy(port: number = 8888): Promise<any> {
    return this.safeAPICall('proxy.start', () => 
      this.adapter.startProxy(port)
    )
  }

  async stopProxy(): Promise<any> {
    return this.safeAPICall('proxy.stop', () => 
      this.adapter.stopProxy()
    )
  }

  async getProxyStatus(): Promise<any> {
    return this.safeAPICall('proxy.getStatus', () => 
      this.adapter.getProxyStatus()
    )
  }

  async getCACertificateInfo(): Promise<any> {
    return this.safeAPICall('certificate.getInfo', async () =>
      this.adapter.getCACertificateInfo?.()
    )
  }

  async installCACertificate(): Promise<any> {
    return this.safeAPICall('certificate.install', async () =>
      this.adapter.installCACertificate?.()
    )
  }

  async restartProxy(port: number = 8888): Promise<any> {
    return this.safeAPICall('proxy.restart', () => 
      this.adapter.restartProxy(port)
    )
  }

  // Request management methods - 使用safeAPICall包装
  async getRequests(limit: number = 100, offset: number = 0): Promise<RequestItem[]> {
    return this.safeAPICall('requests.list', async () => {
      const result = await this.adapter.getRequests({ limit, offset })
      
      if (!Array.isArray(result)) {
        throw new Error('IPC返回的请求数据不是数组格式')
      }

      // 适配层已统一转为 RequestItem（camelCase），此处禁止二次转换
      return result
    })
  }

  async getRequest(id: string): Promise<RequestItem | null> {
    return this.safeAPICall('requests.get', async () => {
      return await this.adapter.getRequest(id)
    })
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return this.safeAPICall('requests.delete', () => 
      this.adapter.deleteRequests(ids)
    )
  }

  async exportRequests(format: string = 'json'): Promise<any> {
    await this.ensureConnection()
    return this.adapter.exportFile?.({}, format) || Promise.resolve('')
  }

  async clearAllRequests(): Promise<any> {
    return this.safeAPICall('requests.clear', () => 
      this.adapter.clearRequests()
    )
  }

  // Intercept control methods
  async enableIntercept(): Promise<any> {
    return this.safeAPICall('intercept.enable', () => 
      this.adapter.enableIntercept()
    )
  }

  async disableIntercept(): Promise<any> {
    return this.safeAPICall('intercept.disable', () => 
      this.adapter.disableIntercept()
    )
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return this.safeAPICall('intercept.status', () => 
      this.adapter.getInterceptStatus()
    )
  }

  async forwardInterceptedRequest(requestId: string): Promise<any> {
    return this.safeAPICall('intercept.forward', () => 
      this.adapter.forwardRequest(requestId)
    )
  }

  async dropInterceptedRequest(requestId: string): Promise<any> {
    return this.safeAPICall('intercept.drop', () => 
      this.adapter.dropRequest(requestId)
    )
  }

  async modifyInterceptedRequest(requestId: string, modifications: any): Promise<any> {
    return this.safeAPICall('intercept.modify', () => 
      this.adapter.modifyRequest(requestId, modifications)
    )
  }

  async forwardAllInterceptedRequests(): Promise<any> {
    return this.safeAPICall('intercept.forwardAll', () => 
      this.adapter.forwardAllRequests()
    )
  }

  async dropAllInterceptedRequests(): Promise<any> {
    return this.safeAPICall('intercept.dropAll', () => 
      this.adapter.dropAllRequests()
    )
  }

  async resetSequenceNumbers(): Promise<void> {
    return this.safeAPICall('sequence.reset', () =>
      this.adapter.resetSequenceNumbers()
    )
  }

  // 更新请求元数据（备注、颜色标记等）- 使用safeAPICall包装
  async updateRequestMetadata(requestId: string, metadata: { note?: string; color?: string }): Promise<any> {
    return this.safeAPICall('requests.updateMetadata', () => {
      if (!this.adapter.updateRequestMetadata) {
        throw new Error('当前通信适配器不支持更新请求元数据')
      }
      return this.adapter.updateRequestMetadata(requestId, metadata)
    })
  }

  // 切换拦截状态
  async toggleIntercept(enabled: boolean): Promise<any> {
    return this.safeAPICall('intercept.toggle', () =>
      enabled ? this.adapter.enableIntercept() : this.adapter.disableIntercept()
    )
  }

  // 处理拦截的请求（转发或丢弃）
  async handleInterceptedRequest(requestId: string | number, action: 'forward' | 'drop'): Promise<any> {
    return this.safeAPICall(`intercept.${action}`, () =>
      action === 'forward'
        ? this.adapter.forwardRequest(String(requestId))
        : this.adapter.dropRequest(String(requestId))
    )
  }

  // Window and application control
  async minimizeWindow(): Promise<boolean> {
    return this.adapter.minimizeWindow?.() || false
  }

  async maximizeWindow(): Promise<boolean> {
    return this.adapter.maximizeWindow?.() || false
  }

  async closeWindow(): Promise<boolean> {
    return this.adapter.closeWindow?.() || false
  }

  async quitApplication(): Promise<boolean> {
    return this.adapter.quitApp?.() || false
  }

  async restartApplication(): Promise<boolean> {
    return this.adapter.restartApp?.() || false
  }

  async getApplicationVersion(): Promise<string> {
    return this.adapter.getAppVersion?.() || '1.0.0'
  }

  // File operations
  async openFileDialog(options?: any): Promise<string[]> {
    return this.adapter.openFile?.(options) || []
  }

  async saveFileDialog(data: string, options?: any): Promise<string> {
    return this.adapter.saveFile?.(data, options) || ''
  }

  async exportFileDialog(data: any, format: string): Promise<string> {
    return this.adapter.exportFile?.(data, format) || ''
  }

  // System information and operations
  async getSystemInfo(): Promise<any> {
    return this.safeAPICall('system.info', async () => {
      if (this.adapter.getSystemInfo) {
        return await this.adapter.getSystemInfo()
      } else {
        return { 
          status: 'unavailable',
          message: 'System info not supported by current adapter'
        }
      }
    })
  }

  async backupData(path?: string): Promise<any> {
    return this.adapter.backupData?.(path)
  }

  async restoreData(path: string): Promise<any> {
    return this.adapter.restoreData?.(path)
  }

  // Event management (for compatibility)
  onRequestCaptured(callback: (transaction: any) => void): void {
    this.adapter.on('requestCaptured', callback)
  }

  onResponseCaptured(callback: (data: any) => void): void {
    this.adapter.on('responseCaptured', callback)
  }

  onProxyStatusChanged(callback: (status: any) => void): void {
    this.adapter.on('proxyStatus', callback)
  }

  onInterceptStatusChanged(callback: (enabled: boolean) => void): void {
    this.adapter.on('interceptStatusChanged', callback)
  }

  onInterceptQueueUpdated(callback: (queue: any[]) => void): void {
    this.adapter.on('interceptQueueUpdated', callback)
  }

  offEvent(event: string, callback?: Function): void {
    this.adapter.off(event, callback)
  }

  // Connection management
  async testConnection(): Promise<boolean> {
    try {
      await this.adapter.connect()
      return this.adapter.isConnected()
    } catch {
      return false
    }
  }

  get isConnected(): boolean {
    return this.adapter.isConnected()
  }

  get connectionStatus(): any {
    return {
      connected: this.adapter.isConnected(),
      environment: CommunicationFactory.getAvailableCommunicationMethods()
    }
  }

  async reconnect(): Promise<void> {
    return this.safeAPICall('connection.reconnect', async () => {
      this.adapter.disconnect()
      await this.adapter.connect()
    })
  }

  // IPC状态监控方法
  getIPCStatus() {
    return ipcStatusMonitor.getStatus()
  }

  getIPCDiagnostics() {
    return ipcStatusMonitor.getDiagnostics()
  }

  async attemptReconnect(): Promise<boolean> {
    logger.info('Manual IPC reconnection requested via API')
    return await ipcStatusMonitor.attemptReconnect()
  }

  clearIPCErrors(): void {
    logger.info('Clearing IPC error history via API')
    ipcStatusMonitor.clearErrorHistory()
  }

  // 添加状态监听器
  addIPCStatusListener(listener: (status: any) => void): void {
    ipcStatusMonitor.addStatusListener(listener)
  }

  // 移除状态监听器
  removeIPCStatusListener(listener: (status: any) => void): void {
    ipcStatusMonitor.removeStatusListener(listener)
  }

  // Replay functionality - 使用safeAPICall包装
  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return this.safeAPICall('replay.start', () => 
      this.adapter.replayRequestWithConfig(request, config)
    )
  }

  // Statistics - 使用safeAPICall包装
  async getStatistics(): Promise<any> {
    return this.safeAPICall('stats.get', () => 
      this.adapter.getStatistics()
    )
  }

  // Utility methods for data conversion
  private convertToRequestItem(req: any): RequestItem {
    return {
      id: req.id,
      sequence_number: req.sequence_number,
      
      // 20-field enhanced structure
      dataSequence: req.display_index || req.sequence_number || 0,
      method: req.method || 'GET',
      host: req.host || '',
      targetPort: req.port || 80,
      url: req.url || req.path || '',
      path: req.path || req.url || '',
      statusCode: this.extractStatusCode(req),
      
      // Time and size fields
      dateTime: new Date(req.timestamp || req.created_at || Date.now()),
      responseLength: req.response_size || req.size || 0,
      contentType: req.content_type || 'unknown',
      hasParams: this.hasUrlParams(req.url || req.path || ''),
      
      // Boolean flags
      isModified: req.is_modified || false,
      isTLS: req.is_tls || req.url?.startsWith('https://') || false,
      
      // Optional fields
      fileExtension: req.file_extension || this.extractFileExtension(req.url || req.path || ''),
      userAgent: req.user_agent || this.extractHeaderValue(req.headers, 'user-agent'),
      ipAddress: req.ip_address || '127.0.0.1',
      note: req.note || '',
      startTime: req.start_time ? new Date(req.start_time) : undefined,
      endTime: req.end_time ? new Date(req.end_time) : undefined,
      pageTitle: req.page_title || '',
      referrer: req.referrer || this.extractHeaderValue(req.headers, 'referer'),
      listenPort: req.listen_port || 8888,
      colorMark: req.color || '',
      
      // Backward compatibility
      timestamp: new Date(req.timestamp || req.created_at || Date.now()),
      duration: req.duration || 0,
      headers: this.parseHeaders(req.headers),
      responseHeaders: this.parseHeaders(req.response_headers),
      requestBody: req.body || '',
      responseBody: req.response_body || '',
      color: req.color || '',
      
      // Additional compatibility fields
      requestSize: this.calculateRequestSize(req),
      responseSize: req.response_size || req.size || 0,
      marked: req.marked || false,
      comment: req.comment || req.note || '',
      intercepted: req.intercepted || false,
      notes: req.note || '',
    }
  }

  private extractStatusCode(req: any): number {
    // Try different possible fields for status code
    return req.status_code || req.statusCode || req.response?.status_code || 0
  }

  private hasUrlParams(url: string): boolean {
    return url.includes('?') && url.includes('=')
  }

  private extractFileExtension(url: string): string {
    const path = url.split('?')[0] // Remove query params
    const pathParts = path.split('/')
    const fileName = pathParts[pathParts.length - 1]
    const extensionMatch = fileName.match(/\.([^.]+)$/)
    return extensionMatch ? extensionMatch[1] : ''
  }

  private extractHeaderValue(headers: any, headerName: string): string {
    if (!headers) return ''
    
    if (typeof headers === 'string') {
      try {
        headers = JSON.parse(headers)
      } catch {
        return ''
      }
    }
    
    const lowerHeaderName = headerName.toLowerCase()
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === lowerHeaderName) {
        return String(value)
      }
    }
    
    return ''
  }

  private parseHeaders(headers: any): Record<string, string> {
    if (!headers) return {}
    
    if (typeof headers === 'string') {
      try {
        return JSON.parse(headers)
      } catch {
        return {}
      }
    }
    
    if (typeof headers === 'object') {
      return headers
    }
    
    return {}
  }

  private calculateRequestSize(req: any): number {
    let size = 0
    
    // Add method, URL, and headers size estimation
    size += (req.method || '').length
    size += (req.url || req.path || '').length
    
    // Add headers size estimation
    const headers = this.parseHeaders(req.headers)
    for (const [key, value] of Object.entries(headers)) {
      size += key.length + String(value).length + 4 // +4 for ": " and "\r\n"
    }
    
    // Add body size
    size += (req.body || '').length
    
    return size
  }

  // 获取拦截规则 - 遵循单一职责原则，DRY原则
  async getInterceptRules(): Promise<InterceptRule[]> {
    return this.safeAPICall('getInterceptRules', async () => {
      logger.debug('Getting intercept rules via IPC adapter')
      // 直接调用适配器的专用方法，而不是通用call方法
      const result = await this.adapter.getInterceptRules()
      
      if (!result || !Array.isArray(result)) {
        logger.warn('Invalid intercept rules response format', { result })
        return []
      }
      
      logger.info('Intercept rules loaded successfully', { count: result.length })
      return result
    })
  }

  // 获取拦截队列 - 组合现有功能
  async getInterceptQueue(): Promise<RequestItem[]> {
    await this.ensureConnection()
    
    try {
      logger.debug('Getting intercept queue via IPC adapter')
      // 利用现有的适配器和错误处理
      const rawQueue = await this.adapter.call('intercept.getQueue', {})
      
      if (!rawQueue || !Array.isArray(rawQueue)) {
        logger.warn('Invalid intercept queue response format', { rawQueue })
        return []
      }
      
      // 复用现有的数据转换逻辑
      const queue = rawQueue.map(item => this.convertToRequestItem(item))
      
      logger.info('Intercept queue loaded successfully', { count: queue.length })
      ipcStatusMonitor.reportOperationSuccess('getInterceptQueue')
      return queue
    } catch (error: any) {
      logger.error('Failed to get intercept queue', { error: error?.message || String(error) })
      ipcStatusMonitor.reportOperationError(error || new Error(String(error)), 'getInterceptQueue')
      throw new Error(`获取拦截队列失败: ${error?.message || String(error)}`)
    }
  }

  // 获取重放历史记录 - DRY原则，复用分页逻辑
  async getReplayHistory(params?: { 
    project_id?: number; 
    limit?: number; 
    offset?: number 
  }): Promise<any[]> {
    await this.ensureConnection()
    
    try {
      logger.debug('Getting replay history via IPC adapter', { params })
      // 组合现有的分页和过滤机制
      const result = await this.adapter.call('replay.getHistory', {
        project_id: params?.project_id || 1,
        limit: params?.limit || 100,
        offset: params?.offset || 0
      })
      
      if (!result || !Array.isArray(result)) {
        logger.warn('Invalid replay history response format', { result })
        return []
      }
      
      logger.info('Replay history loaded successfully', { count: result.length })
      ipcStatusMonitor.reportOperationSuccess('getReplayHistory')
      return result
    } catch (error: any) {
      logger.error('Failed to get replay history', { error: error?.message || String(error) })
      ipcStatusMonitor.reportOperationError(error || new Error(String(error)), 'getReplayHistory')
      throw new Error(`获取重放历史失败: ${error?.message || String(error)}`)
    }
  }
}

// Default IPC API service instance
export const ipcApiService = new IPCApiService()

// Export for compatibility
export { ipcApiService as apiService }