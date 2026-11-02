import type { CommunicationAdapter } from './communicationAdapter'
import type {
  FileFilter,
  FilterResult,
  FilterScript,
  ProxyListenerConfig,
  RequestFilterOperationConfig,
  RequestItem,
  ScopeConfig
} from './apiTypes'
import type { SiteMapHost, SiteMapRequest } from './sitemapTypes'
import { tauriApi } from './tauriApi'
import { filterTauriApi } from './filterTauriApi'
import { WsAdapterBase } from './wsAdapterBase'
import { wsTauriApi } from './wsTauriApi'
import { dispatchAdapterCall } from './adapterDispatch'
import { logger } from '../../utils/logger'
/**
 * Tauri 适配器 - 使用 Tauri invoke/event 与 Rust 后端通信
 */
export class TauriAdapter extends WsAdapterBase implements CommunicationAdapter {
  private connected = false
  private eventListeners: Map<string, Function[]> = new Map()

  async connect(): Promise<void> {
    this.connected = true
    await tauriApi.initialize()
    await wsTauriApi.initialize()
    logger.info('Tauri adapter connected')
  }

  disconnect(): void {
    this.connected = false
    this.eventListeners.clear()
    logger.info('Tauri adapter disconnected')
  }

  isConnected(): boolean {
    return this.connected
  }

  async startProxy(port?: number): Promise<any> {
    return tauriApi.startProxy(port)
  }

  async stopProxy(): Promise<any> {
    return tauriApi.stopProxy()
  }

  async getProxyStatus(): Promise<any> {
    return tauriApi.getProxyStatus()
  }

  async restartProxy(port?: number): Promise<any> {
    return tauriApi.restartProxy(port)
  }

  async getProxyConfig(): Promise<any> {
    return tauriApi.getProxyConfig()
  }

  async saveProxyListeners(listeners: ProxyListenerConfig[]): Promise<any> {
    return tauriApi.saveProxyListeners(listeners)
  }

  async getRequests(options?: any): Promise<RequestItem[]> {
    return tauriApi.getRequests(options?.limit || 100, options?.offset || 0)
  }

  async getRequest(id: string): Promise<any> {
    return tauriApi.getRequest(id)
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return tauriApi.deleteRequests(ids)
  }

  async clearRequests(): Promise<any> {
    return tauriApi.clearAllRequests()
  }

  async filterRequests(
    operationId: string,
    ids: string[],
    config: RequestFilterOperationConfig
  ): Promise<FilterResult> {
    return filterTauriApi.filterRequests(operationId, ids, config)
  }

  async cancelRequestFilter(operationId: string): Promise<void> {
    return filterTauriApi.cancelRequestFilter(operationId)
  }

  async getScope(): Promise<ScopeConfig> {
    return filterTauriApi.getScope()
  }

  async saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return filterTauriApi.saveScope(config)
  }

  async loadScopeFile(path: string): Promise<ScopeConfig> {
    return filterTauriApi.loadScopeFile(path)
  }

  async getFilterScriptLibrary(): Promise<FilterScript[]> {
    return filterTauriApi.getFilterScriptLibrary()
  }

  async upsertFilterScript(script: FilterScript): Promise<FilterScript> {
    return filterTauriApi.upsertFilterScript(script)
  }

  async setFilterScriptEnabled(id: string, enabled: boolean): Promise<FilterScript[]> {
    return filterTauriApi.setFilterScriptEnabled(id, enabled)
  }

  async deleteFilterScript(id: string): Promise<boolean> {
    return filterTauriApi.deleteFilterScript(id)
  }

  async loadFilterScriptFile(path: string): Promise<FilterScript> {
    return filterTauriApi.loadFilterScriptFile(path)
  }

  async readClipboardText(): Promise<string> {
    return filterTauriApi.readClipboardText()
  }

  async enableIntercept(): Promise<any> {
    return tauriApi.enableIntercept()
  }

  async disableIntercept(): Promise<any> {
    return tauriApi.disableIntercept()
  }

  async forwardRequest(requestId: string, bodyDecoded?: boolean): Promise<any> {
    return tauriApi.forwardInterceptedRequest(requestId, bodyDecoded)
  }

  async dropRequest(requestId: string): Promise<any> {
    return tauriApi.dropInterceptedRequest(requestId)
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    return tauriApi.modifyInterceptedRequest(requestId, modifications)
  }

  async replayRequest(request: any, config?: any): Promise<any> {
    return tauriApi.replayRequestWithConfig(request, config || {})
  }

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return tauriApi.replayRequestWithConfig(request, config)
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return tauriApi.getInterceptStatus()
  }

  async forwardAllRequests(): Promise<any> {
    const queue = await tauriApi.getInterceptQueue()
    for (const item of queue) {
      if (item.id) {
        await tauriApi.forwardInterceptedRequest(String(item.id))
      }
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    const queue = await tauriApi.getInterceptQueue()
    for (const item of queue) {
      if (item.id) {
        await tauriApi.dropInterceptedRequest(String(item.id))
      }
    }
    return { success: true }
  }

  async resetSequenceNumbers(): Promise<void> {
    await tauriApi.resetSequenceNumbers()
  }

  async getStatistics(): Promise<any> {
    return tauriApi.getStatistics()
  }

  async getCACertificateInfo(): Promise<any> {
    return tauriApi.getCACertificateInfo()
  }

  async installCACertificate(): Promise<any> {
    return tauriApi.installCACertificate()
  }

  async openUrl(url: string): Promise<void> {
    return tauriApi.openUrl(url)
  }

  async call(method: string, params?: any): Promise<any> {
    return dispatchAdapterCall(this, method, params)
  }

  async getInterceptRules(): Promise<any[]> {
    return tauriApi.getInterceptRules()
  }

  async getInterceptQueue(): Promise<any[]> {
    return tauriApi.getInterceptQueue()
  }

  async updateRequestMetadata(requestId: string, metadata: { note?: string; color?: string }): Promise<any> {
    return tauriApi.updateRequestMetadata(requestId, metadata)
  }

  async getReplayHistory(params?: any): Promise<any[]> {
    return tauriApi.getReplayHistory(params?.limit || 100, params?.offset || 0)
  }

  async listSiteMap(): Promise<SiteMapHost[]> {
    return tauriApi.listSiteMap()
  }

  async listSiteMapRequests(
    host: string,
    pathPrefix?: string,
    limit: number = 500
  ): Promise<SiteMapRequest[]> {
    return tauriApi.listSiteMapRequests(host, pathPrefix, limit)
  }

  on(event: string, callback: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)

    switch (event) {
      case 'requestCaptured':
        tauriApi.onRequestCaptured((data: any) => callback(data))
        break
      case 'responseCaptured':
        tauriApi.onResponseCaptured((data: any) => callback(data))
        break
      case 'proxyStatus':
        tauriApi.onProxyStatusChanged((data: any) => callback(data))
        break
      case 'interceptStatusChanged':
        tauriApi.onInterceptStatusChanged((data: any) => callback(data))
        break
      case 'interceptQueueUpdated':
        tauriApi.onInterceptQueueUpdated((data: any) => callback(data))
        break
      case 'requestUpdated':
        tauriApi.onRequestUpdated((data: any) => callback(data))
        break
      case 'pluginStatusChanged':
        tauriApi.onPluginStatusChanged((data: any) => callback(data))
        break
      case 'pluginOutput':
        tauriApi.onPluginOutput((data: any) => callback(data))
        break
      case 'pluginFinding':
        tauriApi.onPluginFinding((data: any) => callback(data))
        break
      case 'websocketSessionCaptured':
        wsTauriApi.onSessionCaptured((data: any) => callback(data))
        break
      case 'websocketFrameCaptured':
        wsTauriApi.onFrameCaptured((data: any) => callback(data))
        break
      case 'websocketSessionClosed':
        wsTauriApi.onSessionClosed((data: any) => callback(data))
        break
    }
  }

  off(event: string, callback?: Function): void {
    const listeners = this.eventListeners.get(event)
    if (!listeners) return

    if (callback) {
      const index = listeners.indexOf(callback)
      if (index > -1) listeners.splice(index, 1)
    } else {
      this.eventListeners.set(event, [])
    }
  }

  async minimizeWindow(): Promise<boolean> {
    return false
  }

  async maximizeWindow(): Promise<boolean> {
    return false
  }

  async closeWindow(): Promise<boolean> {
    return false
  }

  async quitApp(): Promise<boolean> {
    return false
  }

  async restartApp(): Promise<boolean> {
    return false
  }

  async getAppVersion(): Promise<string> {
    return tauriApi.getAppVersion()
  }

  async openFile(options?: { filters?: FileFilter[] }): Promise<string[]> {
    return tauriApi.openFileDialog(options?.filters)
  }

  async saveFile(data: string, options?: any): Promise<string> {
    return tauriApi.saveFileDialog(data, options)
  }

  async exportFile(data: any, format: string): Promise<string> {
    return tauriApi.exportFile(data, format)
  }

  async saveBinaryFile(
    data: Uint8Array,
    options: { defaultPath: string; filters?: FileFilter[] }
  ): Promise<string> {
    return tauriApi.saveBinaryFile(data, options)
  }

  async copyImageToClipboard(png: Uint8Array): Promise<void> {
    return tauriApi.copyImageToClipboard(png)
  }

  async getSystemInfo(): Promise<any> {
    return tauriApi.getSystemInfo()
  }

  async backupData(_path?: string): Promise<any> {
    return { success: false }
  }

  async restoreData(_path: string): Promise<any> {
    return { success: false }
  }
}
