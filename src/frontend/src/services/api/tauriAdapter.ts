import type { CommunicationAdapter } from './communicationAdapter'
import type {
  FileFilter, FilterMatchValidation, FilterResult, FilterScript, MatchFilterPayload,
  ProxyListenerConfig, RequestFilterOperationConfig, RequestItem, TextShotRenderRequest
} from './apiTypes'
import type { SiteMapHost, SiteMapRequest } from './sitemapTypes'
import { tauriApi } from './tauriApi'
import { invokeRenderTextShotClipboard, invokeRenderTextShotFile } from './pngStitch'
import { filterTauriApi } from './filterTauriApi'
import { projectTauriApi } from './projectTauriApi'
import { intruderTauriApi } from './intruderTauriApi'
import { hammerTauriApi } from './hammerTauriApi'
import { authzTauriApi } from './authzTauriApi'
import { pipelineTauriApi } from './pipelineTauriApi'
import { PipelineAdapterBase } from './pipelineAdapterBase'
import { trafficTauriApi } from './trafficTauriApi'
import { mobileTauriApi } from './mobileTauriApi'
import { wsTauriApi } from './wsTauriApi'
import { networkTauriApi } from './networkTauriApi'
import { replayStreamTauriApi } from './replayStreamTauriApi'
import { bindTauriEvent } from './tauriEventBindings'
import { dispatchAdapterCall } from './adapterDispatch'
import { logger } from '../../utils/logger'
/**
 * Tauri 适配器 - 使用 Tauri invoke/event 与 Rust 后端通信
 */
export class TauriAdapter extends PipelineAdapterBase implements CommunicationAdapter {
  private connected = false
  private eventListeners: Map<string, Function[]> = new Map()

  async connect(): Promise<void> {
    this.connected = true
    await tauriApi.initialize()
    await projectTauriApi.initialize()
    await trafficTauriApi.initialize()
    await intruderTauriApi.initialize()
    await hammerTauriApi.initialize()
    await authzTauriApi.initialize()
    await pipelineTauriApi.initialize()
    await wsTauriApi.initialize()
    await networkTauriApi.initialize()
    await replayStreamTauriApi.initialize()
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

  async filterRequests(operationId: string, ids: string[], config: RequestFilterOperationConfig): Promise<FilterResult> {
    return filterTauriApi.filterRequests(operationId, ids, config)
  }

  async cancelRequestFilter(operationId: string): Promise<void> {
    return filterTauriApi.cancelRequestFilter(operationId)
  }

  async validateFilterMatchConfig(matchConfig: MatchFilterPayload): Promise<FilterMatchValidation> {
    return filterTauriApi.validateFilterMatchConfig(matchConfig)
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

  async readTextFile(path: string): Promise<string> {
    return filterTauriApi.readTextFile(path)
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

    bindTauriEvent(event, (data: any) => callback(data))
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

  async stitchPngChunks(chunks: Uint8Array[]): Promise<Uint8Array> {
    return tauriApi.stitchPngChunks(chunks)
  }

  async renderTextShotFile(path: string, request: TextShotRenderRequest): Promise<void> {
    await invokeRenderTextShotFile(path, request)
  }

  async renderTextShotClipboard(request: TextShotRenderRequest): Promise<void> {
    await invokeRenderTextShotClipboard(request)
  }

  async getSystemInfo(): Promise<any> {
    return tauriApi.getSystemInfo()
  }

  async getLanAddresses(): Promise<string[]> {
    return mobileTauriApi.getLanAddresses()
  }

  getProxyQrPayload() {
    return mobileTauriApi.getProxyQrPayload()
  }

  regenerateMobileNickname(style?: string) {
    return mobileTauriApi.regenerateMobileNickname(style)
  }

  getCaPem(): Promise<string> {
    return mobileTauriApi.getCaPem()
  }

  mobileAdbInstallCa() { return mobileTauriApi.mobileAdbInstallCa() }
  startMobilePairing() { return mobileTauriApi.startMobilePairing() }
  getMobilePairingStatus() { return mobileTauriApi.getMobilePairingStatus() }
  stopMobilePairing() { return mobileTauriApi.stopMobilePairing() }

  async backupData(_path?: string): Promise<any> {
    return { success: false }
  }

  async restoreData(_path: string): Promise<any> {
    return { success: false }
  }
}
