import type { CommunicationAdapter } from './communicationAdapter'
import type { RequestItem } from '../api'
import { wailsApi } from '../wailsApi'
import { logger } from '../../utils/logger'

/**
 * Wails 适配器 - 使用 Wails 运行时与 Go 后端通信
 * 
 * 职责：
 * - 适配 CommunicationAdapter 接口到 Wails API
 * - 提供统一的通信接口
 */
export class WailsAdapter implements CommunicationAdapter {
  private connected = false
  private eventListeners: Map<string, Function[]> = new Map()

  async connect(): Promise<void> {
    // Wails 自动连接，无需额外操作
    this.connected = true
    logger.info('Wails adapter connected')
  }

  disconnect(): void {
    this.connected = false
    this.eventListeners.clear()
    logger.info('Wails adapter disconnected')
  }

  isConnected(): boolean {
    return this.connected
  }

  // 代理控制
  async startProxy(port?: number): Promise<any> {
    return wailsApi.startProxy(port || 8888)
  }

  async stopProxy(): Promise<any> {
    return wailsApi.stopProxy()
  }

  async getProxyStatus(): Promise<any> {
    return wailsApi.getProxyStatus()
  }

  async restartProxy(port?: number): Promise<any> {
    return wailsApi.restartProxy(port || 8888)
  }

  // 请求管理
  async getRequests(options?: any): Promise<RequestItem[]> {
    const limit = options?.limit || 100
    const offset = options?.offset || 0
    return wailsApi.getRequests(limit, offset)
  }

  async getRequest(id: string): Promise<any> {
    return wailsApi.getRequest(id)
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return wailsApi.deleteRequests(ids)
  }

  async clearRequests(): Promise<any> {
    return wailsApi.clearAllRequests()
  }

  // 拦截控制
  async enableIntercept(): Promise<any> {
    return wailsApi.enableIntercept()
  }

  async disableIntercept(): Promise<any> {
    return wailsApi.disableIntercept()
  }

  async forwardRequest(requestId: string): Promise<any> {
    return wailsApi.forwardInterceptedRequest(requestId)
  }

  async dropRequest(requestId: string): Promise<any> {
    return wailsApi.dropInterceptedRequest(requestId)
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    return wailsApi.modifyInterceptedRequest(requestId, modifications)
  }

  // 重放功能
  async replayRequest(request: any, config?: any): Promise<any> {
    return wailsApi.replayRequestWithConfig(request, config || {})
  }

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return wailsApi.replayRequestWithConfig(request, config)
  }

  // 拦截状态和批量操作
  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return wailsApi.getInterceptStatus()
  }

  async forwardAllRequests(): Promise<any> {
    // 获取拦截队列并逐个转发
    const queue = await wailsApi.getInterceptQueue()
    for (const item of queue) {
      if (item.id) {
        await wailsApi.forwardInterceptedRequest(String(item.id))
      }
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    // 获取拦截队列并逐个丢弃
    const queue = await wailsApi.getInterceptQueue()
    for (const item of queue) {
      if (item.id) {
        await wailsApi.dropInterceptedRequest(String(item.id))
      }
    }
    return { success: true }
  }

  async resetSequenceNumbers(): Promise<void> {
    // Wails 暂不支持此功能
    logger.warn('resetSequenceNumbers not implemented in Wails adapter')
  }

  // 统计信息
  async getStatistics(): Promise<any> {
    return wailsApi.getStatistics()
  }

  // 证书管理
  async getCACertificateInfo(): Promise<any> {
    return wailsApi.getCACertificateInfo()
  }

  async installCACertificate(): Promise<any> {
    return wailsApi.installCACertificate()
  }

  // 通用调用方法
  async call(method: string, params?: any): Promise<any> {
    // 根据方法名路由到相应的 API
    switch (method) {
      case 'proxy.start':
        return this.startProxy(params?.port)
      case 'proxy.stop':
        return this.stopProxy()
      case 'proxy.getStatus':
        return this.getProxyStatus()
      case 'requests.list':
        return this.getRequests(params)
      case 'requests.get':
        return this.getRequest(params?.id)
      case 'requests.delete':
        return this.deleteRequests(params?.ids)
      case 'requests.clear':
        return this.clearRequests()
      case 'intercept.enable':
        return this.enableIntercept()
      case 'intercept.disable':
        return this.disableIntercept()
      case 'intercept.getQueue':
        return wailsApi.getInterceptQueue()
      case 'replay.getHistory':
        return wailsApi.getReplayHistory(params?.limit || 100, params?.offset || 0)
      default:
        logger.warn(`Unknown method called: ${method}`, params)
        throw new Error(`Unknown method: ${method}`)
    }
  }

  // 拦截规则和队列管理
  async getInterceptRules(): Promise<any[]> {
    // Wails 暂不支持此功能，返回空数组
    logger.warn('getInterceptRules not implemented in Wails adapter')
    return []
  }

  async getInterceptQueue(): Promise<any[]> {
    return wailsApi.getInterceptQueue()
  }

  // 重放历史管理
  async getReplayHistory(params?: any): Promise<any[]> {
    return wailsApi.getReplayHistory(params?.limit || 100, params?.offset || 0)
  }

  // 事件监听 - 使用 Wails 事件系统
  on(event: string, callback: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)

    // 订阅 Wails 事件
    switch (event) {
      case 'requestCaptured':
        wailsApi.onRequestCaptured((data: any) => callback(data))
        break
      case 'responseCaptured':
        wailsApi.onResponseCaptured((data: any) => callback(data))
        break
      case 'proxyStatus':
        wailsApi.onProxyStatusChanged((data: any) => callback(data))
        break
      case 'interceptStatusChanged':
        wailsApi.onInterceptStatusChanged((data: any) => callback(data))
        break
    }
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

  // 窗口和应用控制（Wails 暂不支持）
  async minimizeWindow(): Promise<boolean> {
    logger.warn('minimizeWindow not implemented in Wails adapter')
    return false
  }

  async maximizeWindow(): Promise<boolean> {
    logger.warn('maximizeWindow not implemented in Wails adapter')
    return false
  }

  async closeWindow(): Promise<boolean> {
    logger.warn('closeWindow not implemented in Wails adapter')
    return false
  }

  async quitApp(): Promise<boolean> {
    logger.warn('quitApp not implemented in Wails adapter')
    return false
  }

  async restartApp(): Promise<boolean> {
    logger.warn('restartApp not implemented in Wails adapter')
    return false
  }

  async getAppVersion(): Promise<string> {
    return wailsApi.getAppVersion()
  }

  // 文件操作
  async openFile(_options?: any): Promise<string[]> {
    const result = await wailsApi.openFileDialog()
    return result
  }

  async saveFile(data: string, options?: any): Promise<string> {
    return wailsApi.saveFileDialog(data, options)
  }

  async exportFile(data: any, format: string): Promise<string> {
    return wailsApi.exportFile(data, format)
  }

  // 系统信息
  async getSystemInfo(): Promise<any> {
    return wailsApi.getSystemInfo()
  }

  async backupData(_path?: string): Promise<any> {
    logger.warn('backupData not implemented in Wails adapter')
    return { success: false }
  }

  async restoreData(_path: string): Promise<any> {
    logger.warn('restoreData not implemented in Wails adapter')
    return { success: false }
  }
}
