import type { CommunicationAdapter } from './communicationAdapter'
import type { RequestItem } from '../api'
import { EnvironmentDetector } from './environmentDetector'

/**
 * Electron IPC 适配器 - 使用Electron IPC和Golang Socket通信
 * 
 * 职责：
 * - 封装DirectIPCClient的复杂性
 * - 提供统一的通信接口
 * - 管理事件监听和连接状态
 */
export class ElectronIPCAdapter implements CommunicationAdapter {
  private electronAPI: any
  private golangAPI: any
  private eventListeners: Map<string, Function[]> = new Map()
  private connected = false

  constructor() {
    // 确保运行在Electron环境
    EnvironmentDetector.requireIPC()
    
    // 获取preload脚本暴露的API
    this.electronAPI = (window as any).electronAPI
    this.golangAPI = (window as any).golangAPI
    
    this.setupEventListeners()
  }

  private setupEventListeners(): void {
    // 设置Golang API事件监听
    if (this.golangAPI) {
      this.golangAPI.onRequestCaptured((data: any) => {
        this.emitEvent('requestCaptured', data)
      })
      
      this.golangAPI.onResponseCaptured((data: any) => {
        this.emitEvent('responseCaptured', data)
      })
      
      this.golangAPI.onProxyStatusChanged((status: any) => {
        this.emitEvent('proxyStatus', status)
      })
      
      this.golangAPI.onInterceptStatusChanged((enabled: boolean) => {
        this.emitEvent('interceptStatusChanged', enabled)
      })
      
      this.golangAPI.onInterceptQueueUpdated((queue: any[]) => {
        this.emitEvent('interceptQueueUpdated', queue)
      })
    }
  }

  private emitEvent(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event) || []
    listeners.forEach(callback => {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    })
  }

  // 连接管理
  async connect(): Promise<void> {
    if (this.golangAPI) {
      this.connected = await this.golangAPI.connect()
      if (this.connected) {
        this.emitEvent('open')
      }
    }
  }

  disconnect(): void {
    if (this.golangAPI) {
      this.golangAPI.disconnect()
    }
    this.connected = false
    this.emitEvent('close')
  }

  isConnected(): boolean {
    return this.connected && this.golangAPI?.isConnected()
  }

  // 代理控制
  async startProxy(port: number = 8888): Promise<any> {
    return this.golangAPI?.proxyStart(port)
  }

  async stopProxy(): Promise<any> {
    return this.golangAPI?.proxyStop()
  }

  async getProxyStatus(): Promise<any> {
    return this.golangAPI?.proxyGetStatus()
  }

  async restartProxy(port: number = 8888): Promise<any> {
    return this.golangAPI?.proxyRestart(port)
  }

  // 请求管理
  async getRequests(options?: any): Promise<RequestItem[]> {
    const response = await this.golangAPI?.requestsList(options)
    return this.convertToRequestItems(response?.requests || [])
  }

  async getRequest(id: string): Promise<any> {
    return this.golangAPI?.requestsGet(id)
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return this.golangAPI?.requestsDelete(ids)
  }

  async clearRequests(): Promise<any> {
    return this.golangAPI?.requestsClear()
  }

  // 拦截控制
  async enableIntercept(): Promise<any> {
    return this.golangAPI?.interceptEnable()
  }

  async disableIntercept(): Promise<any> {
    return this.golangAPI?.interceptDisable()
  }

  async forwardRequest(requestId: string): Promise<any> {
    return this.golangAPI?.interceptForward(requestId)
  }

  async dropRequest(requestId: string): Promise<any> {
    return this.golangAPI?.interceptDrop(requestId)
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    return this.golangAPI?.interceptModify(requestId, modifications)
  }

  // 重放功能
  async replayRequest(request: any, config?: any): Promise<any> {
    // 实现重放逻辑
    return this.golangAPI?.replayStart({
      type: 'single',
      request,
      config: config || {}
    })
  }

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return this.replayRequest(request, config)
  }

  // 统计信息
  async getStatistics(): Promise<any> {
    // 通过请求列表计算统计信息
    const requests = await this.getRequests({ limit: 1000 })
    return this.calculateStats(requests)
  }

  // 窗口和应用控制
  async minimizeWindow(): Promise<boolean> {
    return this.electronAPI?.windowMinimize() || false
  }

  async maximizeWindow(): Promise<boolean> {
    return this.electronAPI?.windowMaximize() || false
  }

  async closeWindow(): Promise<boolean> {
    return this.electronAPI?.windowClose() || false
  }

  async quitApp(): Promise<boolean> {
    return this.electronAPI?.appQuit() || false
  }

  async restartApp(): Promise<boolean> {
    return this.electronAPI?.appRestart() || false
  }

  async getAppVersion(): Promise<string> {
    return this.electronAPI?.appGetVersion() || '1.0.0'
  }

  // 文件操作
  async openFile(options?: any): Promise<string[]> {
    return this.electronAPI?.fileOpen(options) || []
  }

  async saveFile(data: string, options?: any): Promise<string> {
    return this.electronAPI?.fileSave(data, options) || ''
  }

  async exportFile(data: any, format: string): Promise<string> {
    return this.electronAPI?.fileExport(data, format) || ''
  }

  // 系统信息
  async getSystemInfo(): Promise<any> {
    return this.electronAPI?.systemGetInfo() || {}
  }

  async backupData(path?: string): Promise<any> {
    return this.electronAPI?.systemBackupData(path)
  }

  async restoreData(path: string): Promise<any> {
    return this.electronAPI?.systemRestoreData(path)
  }

  // 事件监听
  on(event: string, callback: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)
  }

  off(event: string, callback?: Function): void {
    if (!this.eventListeners.has(event)) return
    
    const listeners = this.eventListeners.get(event)!
    if (callback) {
      const index = listeners.indexOf(callback)
      if (index > -1) {
        listeners.splice(index, 1)
      }
    } else {
      this.eventListeners.set(event, [])
    }
  }

  // 辅助方法
  private convertToRequestItems(requests: any[]): RequestItem[] {
    return requests.map(req => ({
      id: req.id,
      sequence_number: req.sequence_number || 0,
      dataSequence: req.display_index || req.sequence_number || 0,
      method: req.method || 'GET',
      host: req.host || '',
      targetPort: req.port || 80,
      url: req.url || req.path || '',
      path: req.path || req.url || '',
      statusCode: req.status_code || req.statusCode || 0,
      dateTime: new Date(req.timestamp || req.created_at || Date.now()),
      responseLength: req.response_size || req.size || 0,
      contentType: req.content_type || 'unknown',
      hasParams: (req.url || req.path || '').includes('?'),
      isModified: req.is_modified || false,
      isTLS: req.is_tls || req.url?.startsWith('https://') || false,
      timestamp: new Date(req.timestamp || req.created_at || Date.now()),
      duration: req.duration || 0,
      headers: this.parseHeaders(req.headers),
      responseHeaders: this.parseHeaders(req.response_headers),
      requestBody: req.body || '',
      responseBody: req.response_body || ''
    }))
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

  private calculateStats(requests: RequestItem[]): any {
    const totalRequests = requests.length
    const responsesWithStatus = requests.filter(req => req.statusCode > 0)
    const successfulResponses = responsesWithStatus.filter(req => req.statusCode >= 200 && req.statusCode < 400)
    const errorResponses = responsesWithStatus.filter(req => req.statusCode >= 400)

    return {
      totalRequests,
      totalResponses: responsesWithStatus.length,
      successfulResponses: successfulResponses.length,
      errorResponses: errorResponses.length,
      averageResponseTime: 0, // 可以从duration计算
      requestRate: 0 // 可以从时间戳计算
    }
  }

  // 通用调用方法 - 将method路由到具体的golangAPI方法
  async call(method: string, params?: any): Promise<any> {
    if (!this.golangAPI) {
      throw new Error('Golang API not available in Electron environment')
    }

    // 根据method名称路由到具体的golangAPI方法
    switch (method) {
      case 'intercept.getRules':
        return this.golangAPI.interceptGetRules?.(params) || []
      case 'intercept.getQueue':
        return this.golangAPI.interceptGetQueue?.(params) || []
      case 'intercept.status':
        return this.golangAPI.interceptGetStatus?.() || { enabled: false }
      case 'intercept.forwardAll':
        return this.golangAPI.interceptForwardAll?.()
      case 'intercept.dropAll':
        return this.golangAPI.interceptDropAll?.()
      case 'replay.getHistory':
        return this.golangAPI.replayGetHistory?.(params) || []
      case 'sequence.reset':
        return this.golangAPI.sequenceReset?.()
      case 'proxy.start':
        return this.golangAPI.proxyStart?.(params?.port || 8888)
      case 'proxy.stop':
        return this.golangAPI.proxyStop?.()
      case 'proxy.getStatus':
        return this.golangAPI.proxyGetStatus?.()
      case 'requests.list':
        return this.golangAPI.requestsList?.(params)
      case 'requests.get':
        return this.golangAPI.requestsGet?.(params?.id)
      case 'requests.delete':
        return this.golangAPI.requestsDelete?.(params?.ids)
      case 'requests.clear':
        return this.golangAPI.requestsClear?.()
      case 'stats.get':
        return this.golangAPI.statsGet?.() || {}
      default:
        throw new Error(`Unknown method: ${method}`)
    }
  }

  // 获取拦截规则
  async getInterceptRules(): Promise<any[]> {
    try {
      const result = await this.golangAPI?.interceptGetRules?.() || []
      return Array.isArray(result) ? result : []
    } catch (error) {
      console.error('Failed to get intercept rules:', error)
      return []
    }
  }

  // 获取拦截队列
  async getInterceptQueue(): Promise<any[]> {
    try {
      const result = await this.golangAPI?.interceptGetQueue?.() || []
      return Array.isArray(result) ? result : []
    } catch (error) {
      console.error('Failed to get intercept queue:', error)
      return []
    }
  }

  // 获取重放历史
  async getReplayHistory(params?: any): Promise<any[]> {
    try {
      const result = await this.golangAPI?.replayGetHistory?.(params) || []
      return Array.isArray(result) ? result : []
    } catch (error) {
      console.error('Failed to get replay history:', error)
      return []
    }
  }

  // 拦截状态获取
  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return this.golangAPI?.interceptGetStatus?.() || { enabled: false }
  }

  // 批量转发所有拦截的请求
  async forwardAllRequests(): Promise<any> {
    return this.golangAPI?.interceptForwardAll?.()
  }

  // 批量丢弃所有拦截的请求
  async dropAllRequests(): Promise<any> {
    return this.golangAPI?.interceptDropAll?.()
  }

  // 重置序列号
  async resetSequenceNumbers(): Promise<void> {
    await this.golangAPI?.sequenceReset?.()
  }
}