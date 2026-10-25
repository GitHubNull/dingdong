import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { RequestItem } from '../api'
import { convertToRequestItem } from './requestItemMapper'

type EventCallback = (data: any) => void

const EVENT_NAMES = [
  'request:captured',
  'response:captured',
  'proxy:statusChanged',
  'intercept:statusChanged',
  'intercept:queueUpdated',
] as const

class TauriApiService {
  private eventListeners: Map<string, EventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      for (const name of EVENT_NAMES) {
        try {
          const unlisten = await listen(name, (event) => this.emitEvent(name, event.payload))
          this.unlisteners.push(unlisten)
        } catch (error) {
          console.warn(`Failed to listen for ${name}:`, error)
        }
      }
    })()
    return this.initializePromise
  }

  async startProxy(port: number = 8888): Promise<any> {
    return { success: false, port, message: '代理后端将在 Phase 4 接入' }
  }

  async stopProxy(): Promise<any> {
    return { success: false, message: '代理后端将在 Phase 4 接入' }
  }

  async getProxyStatus(): Promise<any> {
    return { running: false, port: 0, startTime: null, captureCount: 0 }
  }

  async restartProxy(port: number = 8888): Promise<any> {
    return this.startProxy(port)
  }

  async getCACertificateInfo(): Promise<any> {
    return { exists: false, path: '', subject: '', sha256: '', not_after: '' }
  }

  async installCACertificate(): Promise<any> {
    return { success: false, message: '证书安装将在 Phase 3 接入', details: '' }
  }

  async getRequests(_limit: number = 100, _offset: number = 0): Promise<RequestItem[]> {
    return []
  }

  async getRequest(_id: string): Promise<RequestItem | null> {
    return null
  }

  async deleteRequests(_ids: string[]): Promise<any> {
    return { success: false, deletedCount: 0 }
  }

  async clearAllRequests(): Promise<any> {
    return { success: false }
  }

  async getRequestCount(): Promise<number> {
    return 0
  }

  async enableIntercept(): Promise<any> {
    return { success: false, enabled: false, message: '拦截后端将在 Phase 7 接入' }
  }

  async disableIntercept(): Promise<any> {
    return { success: false, enabled: false, message: '拦截后端将在 Phase 7 接入' }
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return { enabled: false }
  }

  async forwardInterceptedRequest(_requestId: string): Promise<any> {
    return { success: false }
  }

  async dropInterceptedRequest(_requestId: string): Promise<any> {
    return { success: false }
  }

  async modifyInterceptedRequest(_requestId: string, _modifications: any): Promise<any> {
    return { success: false }
  }

  async getInterceptQueue(): Promise<RequestItem[]> {
    return []
  }

  async forwardAllRequests(): Promise<any> {
    return { success: false }
  }

  async dropAllRequests(): Promise<any> {
    return { success: false }
  }

  async forwardAllInterceptedRequests(): Promise<any> {
    return this.forwardAllRequests()
  }

  async dropAllInterceptedRequests(): Promise<any> {
    return this.dropAllRequests()
  }

  async replayRequestWithConfig(_request: any, _config: any): Promise<any> {
    return { success: false, error: '重放后端将在 Phase 7 接入' }
  }

  async getInterceptRules(): Promise<any[]> {
    return []
  }

  async resetSequenceNumbers(): Promise<void> {}

  async getReplayHistory(_limit: number = 100, _offset: number = 0): Promise<any[]> {
    return []
  }

  async openFileDialog(): Promise<string[]> {
    const result = await invoke<string>('open_file_dialog')
    return result ? [result] : []
  }

  async saveFileDialog(_data: string, options?: any): Promise<string> {
    const defaultName = options?.defaultPath || 'export.json'
    return invoke<string>('save_file_dialog', { defaultFilename: defaultName })
  }

  async exportFile(_data: any, format: string): Promise<string> {
    const defaultName = `export_${new Date().toISOString().split('T')[0]}.${format}`
    return this.saveFileDialog('', { defaultPath: defaultName })
  }

  async getSystemInfo(): Promise<any> {
    return invoke('get_system_info')
  }

  async getAppVersion(): Promise<string> {
    return invoke<string>('get_app_version')
  }

  async openUrl(url: string): Promise<void> {
    await invoke('open_url', { url })
  }

  async getStatistics(): Promise<any> {
    return {
      totalRequests: 0,
      proxyRunning: false,
      proxyPort: 0,
      successRate: 0,
      avgResponseTime: 0,
      totalBytes: 0,
      memoryUsage: 0,
    }
  }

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
    }
    this.eventListeners.get(event)!.push(callback)
  }

  off(event: string, callback?: EventCallback): void {
    const listeners = this.eventListeners.get(event)
    if (!listeners) return
    if (callback) {
      const index = listeners.indexOf(callback)
      if (index > -1) listeners.splice(index, 1)
    } else {
      this.eventListeners.set(event, [])
    }
  }

  private emitEvent(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event) || []
    for (const callback of listeners) {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    }
  }

  isConnected(): boolean {
    return true
  }

  async connect(): Promise<void> {}

  disconnect(): void {}

  convertToRequestItem(req: any): RequestItem {
    return convertToRequestItem(req)
  }
}

export const tauriApi = new TauriApiService()
export default tauriApi
