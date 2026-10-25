// Wails API Service - 替代原有的 IPC 通信层
import {
  StartProxy,
  StopProxy,
  GetProxyStatus,
  RestartProxy,
  GetRequests,
  GetRequest,
  DeleteRequest,
  ClearRequests,
  GetRequestCount,
  EnableIntercept,
  DisableIntercept,
  GetInterceptStatus,
  ForwardInterceptedRequest,
  DropInterceptedRequest,
  ModifyInterceptedRequest,
  GetInterceptQueue,
  ReplayRequest,
  GetReplayHistory,
  OpenFileDialog,
  SaveFileDialog,
  GetSystemInfo,
  GetAppVersion,
  GetStatistics,
  GetCACertificateInfo,
  InstallCACertificate,
} from '@wails/go/main/App'
import { EventsOn, EventsOff } from '@wails/runtime'
import type { RequestItem } from './api'

// 事件回调类型
type EventCallback = (data: any) => void

class WailsApiService {
  private eventListeners: Map<string, EventCallback[]> = new Map()

  // ==================== Proxy Control ====================

  async startProxy(port: number = 8888): Promise<any> {
    return StartProxy(port)
  }

  async stopProxy(): Promise<any> {
    return StopProxy()
  }

  async getProxyStatus(): Promise<any> {
    return GetProxyStatus()
  }

  // ==================== Certificate ====================

  async getCACertificateInfo(): Promise<any> {
    return GetCACertificateInfo()
  }

  async installCACertificate(): Promise<any> {
    return InstallCACertificate()
  }

  async restartProxy(port: number = 8888): Promise<any> {
    return RestartProxy(port)
  }

  // ==================== Request Management ====================

  async getRequests(limit: number = 100, offset: number = 0): Promise<RequestItem[]> {
    const requests = await GetRequests(limit, offset)
    // 修复：处理返回 null 或 undefined 的情况
    if (!requests || !Array.isArray(requests)) {
      return []
    }
    return requests.map((req: any) => this.convertToRequestItem(req))
  }

  async getRequest(id: string): Promise<RequestItem | null> {
    const idNum = parseInt(id, 10)
    if (isNaN(idNum)) return null
    const request = await GetRequest(idNum)
    return request ? this.convertToRequestItem(request) : null
  }

  async deleteRequests(ids: string[]): Promise<any> {
    // Wails API 只支持单个删除，需要循环调用
    for (const id of ids) {
      const idNum = parseInt(id, 10)
      if (!isNaN(idNum)) {
        await DeleteRequest(idNum)
      }
    }
    return { success: true, deletedCount: ids.length }
  }

  async clearAllRequests(): Promise<any> {
    return ClearRequests()
  }

  async getRequestCount(): Promise<number> {
    const count = await GetRequestCount()
    return Number(count)
  }

  // ==================== Intercept Control ====================

  async enableIntercept(): Promise<any> {
    return EnableIntercept()
  }

  async disableIntercept(): Promise<any> {
    return DisableIntercept()
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    const status = await GetInterceptStatus()
    return { enabled: status.enabled || false }
  }

  async forwardInterceptedRequest(requestId: string): Promise<any> {
    return ForwardInterceptedRequest(requestId)
  }

  async dropInterceptedRequest(requestId: string): Promise<any> {
    return DropInterceptedRequest(requestId)
  }

  async modifyInterceptedRequest(requestId: string, modifications: any): Promise<any> {
    return ModifyInterceptedRequest(requestId, modifications)
  }

  async getInterceptQueue(): Promise<RequestItem[]> {
    const queue = await GetInterceptQueue()
    // 修复：处理返回 null 或 undefined 的情况
    if (!queue || !Array.isArray(queue)) {
      return []
    }
    return queue.map((req: any) => this.convertToRequestItem(req))
  }

  async forwardAllRequests(): Promise<any> {
    const queue = await GetInterceptQueue()
    for (const item of queue) {
      if (item.ID) {
        await ForwardInterceptedRequest(String(item.ID))
      }
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    const queue = await GetInterceptQueue()
    for (const item of queue) {
      if (item.ID) {
        await DropInterceptedRequest(String(item.ID))
      }
    }
    return { success: true }
  }

  // ==================== Replay ====================

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    const requestData = {
      method: request.method,
      url: request.url,
      headers: request.headers || {},
      body: request.requestBody || '',
      ...config,
    }
    return ReplayRequest(requestData)
  }

  // 别名：与 api.ts 的命名保持一致
  async forwardAllInterceptedRequests(): Promise<any> {
    return this.forwardAllRequests()
  }

  async dropAllInterceptedRequests(): Promise<any> {
    return this.dropAllRequests()
  }

  // 后端尚未暴露拦截规则 CRUD 绑定，返回空列表保证编译与调用兼容
  async getInterceptRules(): Promise<any[]> {
    return []
  }

  // 后端尚未暴露序号重置绑定，作为空操作保证编译与调用兼容
  async resetSequenceNumbers(): Promise<void> {
    return Promise.resolve()
  }

  async getReplayHistory(limit: number = 100, offset: number = 0): Promise<any[]> {
    const history = await GetReplayHistory(limit, offset)
    // 修复：处理返回 null 或 undefined 的情况
    if (!history || !Array.isArray(history)) {
      return []
    }
    return history
  }

  // ==================== File Operations ====================

  async openFileDialog(): Promise<string[]> {
    const result = await OpenFileDialog()
    return result ? [result] : []
  }

  async saveFileDialog(_data: string, options?: any): Promise<string> {
    const defaultName = options?.defaultPath || 'export.json'
    return SaveFileDialog(defaultName)
  }

  async exportFile(_data: any, format: string): Promise<string> {
    const defaultName = `export_${new Date().toISOString().split('T')[0]}.${format}`
    return SaveFileDialog(defaultName)
  }

  // ==================== System ====================

  async getSystemInfo(): Promise<any> {
    return GetSystemInfo()
  }

  async getAppVersion(): Promise<string> {
    return GetAppVersion()
  }

  // ==================== Statistics ====================

  async getStatistics(): Promise<any> {
    return GetStatistics()
  }

  // ==================== Event Management ====================

  onRequestCaptured(callback: EventCallback): void {
    this.addEventListener('request:captured', callback)
  }

  onResponseCaptured(callback: EventCallback): void {
    this.addEventListener('response:captured', callback)
  }

  onProxyStatusChanged(callback: EventCallback): void {
    this.addEventListener('proxy:statusChanged', callback)
  }

  onInterceptStatusChanged(callback: EventCallback): void {
    this.addEventListener('intercept:statusChanged', callback)
  }

  onInterceptQueueUpdated(callback: EventCallback): void {
    this.addEventListener('intercept:queueUpdated', callback)
  }

  private addEventListener(event: string, callback: EventCallback): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
      // 使用 Wails 运行时订阅事件
      EventsOn(event, (data: any) => {
        this.emitEvent(event, data)
      })
    }
    this.eventListeners.get(event)!.push(callback)
  }

  off(event: string, callback?: EventCallback): void {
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

    // 如果没有监听器了，取消订阅
    if (this.eventListeners.get(event)!.length === 0) {
      EventsOff(event)
    }
  }

  private emitEvent(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event) || []
    listeners.forEach((callback) => {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    })
  }

  // ==================== Connection (for compatibility) ====================

  isConnected(): boolean {
    // Wails 连接由运行时管理，始终返回 true
    return true
  }

  async connect(): Promise<void> {
    // Wails 自动连接，无需操作
  }

  disconnect(): void {
    // Wails 自动管理连接
  }

  // ==================== Helper Methods ====================

  private convertToRequestItem(req: any): RequestItem {
    // 详情接口返回嵌套 { request, response }；列表接口返回平铺 Request，两者都支持
    const base = req?.request ?? req ?? {}
    const resp = req?.response ?? null

    const statusCode = resp?.status_code ?? base.status_code ?? req?.status_code ?? req?.statusCode ?? 0
    const responseLength = resp?.size ?? base.response_length ?? req?.response_length ?? req?.response_size ?? req?.size ?? 0
    const responseHeaders = resp?.headers ?? req?.response_headers
    const responseBody = resp?.body ?? req?.response_body ?? ''
    const duration = resp?.duration ?? req?.duration ?? 0
    const contentType = resp?.content_type || base.content_type || 'unknown'
    const timestampSource = base.timestamp || base.created_at || req?.timestamp || req?.created_at

    return {
      id: String(base.id || ''),
      sequence_number: base.sequence_number || 0,
      dataSequence: base.data_sequence ?? base.display_index ?? base.sequence_number ?? 0,
      method: base.method || 'GET',
      host: base.host || '',
      targetPort: base.port || 80,
      url: base.url || base.path || '',
      path: base.path || base.url || '',
      statusCode,
      dateTime: new Date(timestampSource || Date.now()),
      responseLength,
      contentType,
      hasParams: (base.url || base.path || '').includes('?'),
      isModified: base.is_modified || false,
      isTLS: base.is_tls || base.url?.startsWith('https://') || false,
      timestamp: new Date(timestampSource || Date.now()),
      duration,
      headers: this.parseHeaders(base.headers),
      responseHeaders: this.parseHeaders(responseHeaders),
      requestBody: base.body || '',
      responseBody,
      color: base.color || '',
      note: base.note || '',
    }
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
}

// 导出单例
export const wailsApi = new WailsApiService()
export default wailsApi
