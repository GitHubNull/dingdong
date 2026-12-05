import { createCommunicationAdapter } from './adapterFactory'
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
import { SessionIpcApiBase } from './sessionIpcBase'
import { logger } from '../../utils/logger'
import { i18n } from '@/i18n'

export class IPCApiService extends SessionIpcApiBase {
  private adapter = createCommunicationAdapter()

  constructor() {
    super()
    void this.initialize()
  }

  private async initialize(): Promise<void> {
    try {
      if (!this.adapter.isConnected()) {
        await this.adapter.connect()
      }
    } catch (error) {
      logger.error('Failed to initialize communication adapter', { error: messageOf(error) })
    }
  }

  protected ipcCall<T>(operation: string, action: () => Promise<T>): Promise<T> {
    return this.call(operation, action)
  }

  protected adapterOf(): CommunicationAdapter {
    return this.adapter
  }

  private async call<T>(operation: string, action: () => Promise<T>): Promise<T> {
    await this.initialize()
    try {
      return await action()
    } catch (error) {
      const message = messageOf(error)
      logger.error(`IPC operation failed: ${operation}`, { error: message })
      throw new Error(i18n.global.t('common.api.ipcFail', { op: operation, msg: message }))
    }
  }

  async startProxy(port?: number): Promise<any> {
    return this.call('proxy.start', () => this.adapter.startProxy(port))
  }

  async stopProxy(): Promise<any> {
    return this.call('proxy.stop', () => this.adapter.stopProxy())
  }

  async restartProxy(port?: number): Promise<any> {
    return this.call('proxy.restart', () => this.adapter.restartProxy(port))
  }

  async getProxyStatus(): Promise<any> {
    return this.call('proxy.status', () => this.adapter.getProxyStatus())
  }

  async getProxyConfig(): Promise<any> {
    return this.call('proxy.getConfig', () => this.adapter.getProxyConfig())
  }

  async saveProxyListeners(listeners: ProxyListenerConfig[]): Promise<any> {
    return this.call('proxy.saveListeners', () => this.adapter.saveProxyListeners(listeners))
  }

  async saveBinaryFile(
    data: Uint8Array,
    options: { defaultPath: string; filters?: FileFilter[] }
  ): Promise<string> {
    return this.call('system.saveBinaryFile', () => {
      if (!this.adapter.saveBinaryFile) throw new Error(i18n.global.t('common.api.noSaveBinary'))
      return this.adapter.saveBinaryFile(data, options)
    })
  }

  async copyImageToClipboard(png: Uint8Array): Promise<void> {
    return this.call('system.copyImageToClipboard', () => {
      if (!this.adapter.copyImageToClipboard) throw new Error(i18n.global.t('common.api.noCopyImage'))
      return this.adapter.copyImageToClipboard(png)
    })
  }

  async getCACertificateInfo(): Promise<any> {
    return this.call('certificate.info', () => this.adapter.getCACertificateInfo?.() ?? Promise.resolve(null))
  }

  async installCACertificate(): Promise<any> {
    return this.call('certificate.install', () => this.adapter.installCACertificate?.() ?? Promise.resolve(null))
  }

  async openUrl(url: string): Promise<void> {
    return this.call('system.openUrl', () => {
      if (!this.adapter.openUrl) throw new Error(i18n.global.t('common.api.noOpenUrl'))
      return this.adapter.openUrl(url)
    })
  }

  async getRequests(limit: number = 100, offset: number = 0): Promise<RequestItem[]> {
    return this.call('requests.list', async () => {
      const result = await this.adapter.getRequests({ limit, offset })
      if (!Array.isArray(result)) throw new Error(i18n.global.t('common.api.listNotArray'))
      return result
    })
  }

  async getRequest(id: string): Promise<RequestItem | null> {
    return this.call('requests.get', () => this.adapter.getRequest(id))
  }

  async getRequestDetail(id: number | string): Promise<RequestItem | null> {
    return this.getRequest(String(id))
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return this.call('requests.delete', () => this.adapter.deleteRequests(ids))
  }

  async clearAllRequests(): Promise<any> {
    return this.call('requests.clear', () => this.adapter.clearRequests())
  }

  async clearRequests(): Promise<any> {
    return this.clearAllRequests()
  }

  async filterRequests(
    operationId: string,
    ids: string[],
    config: RequestFilterOperationConfig
  ): Promise<FilterResult> {
    return this.call('requests.filter', () => this.adapter.filterRequests(operationId, ids, config))
  }

  async cancelRequestFilter(operationId: string): Promise<void> {
    return this.call('requests.filter.cancel', () => this.adapter.cancelRequestFilter(operationId))
  }

  async getScope(): Promise<ScopeConfig> {
    return this.call('scope.get', () => this.adapter.getScope())
  }

  async saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return this.call('scope.save', () => this.adapter.saveScope(config))
  }

  async loadScopeFile(path: string): Promise<ScopeConfig> {
    return this.call('scope.load', () => this.adapter.loadScopeFile(path))
  }

  async getFilterScriptLibrary(): Promise<FilterScript[]> {
    return this.call('filterScript.library', () => this.adapter.getFilterScriptLibrary())
  }

  async upsertFilterScript(script: FilterScript): Promise<FilterScript> {
    return this.call('filterScript.upsert', () => this.adapter.upsertFilterScript(script))
  }

  async setFilterScriptEnabled(id: string, enabled: boolean): Promise<FilterScript[]> {
    return this.call('filterScript.setEnabled', () => this.adapter.setFilterScriptEnabled(id, enabled))
  }

  async deleteFilterScript(id: string): Promise<boolean> {
    return this.call('filterScript.delete', () => this.adapter.deleteFilterScript(id))
  }

  async loadFilterScriptFile(path: string): Promise<FilterScript> {
    return this.call('filterScript.load', () => this.adapter.loadFilterScriptFile(path))
  }

  async readClipboardText(): Promise<string> {
    return this.call('system.readClipboardText', () => this.adapter.readClipboardText())
  }

  /** 读取文本文件内容（Base64，上限 4MB），供 payload 列表/表达式 Load 使用。 */
  async readTextFile(path: string): Promise<string> {
    return this.call('system.readTextFile', () => this.adapter.readTextFile(path))
  }

  async openFileDialog(filters?: FileFilter[]): Promise<string> {
    return this.call('system.openFileDialog', async () => {
      if (!this.adapter.openFile) throw new Error(i18n.global.t('common.api.noOpenFile'))
      const paths = await this.adapter.openFile({ filters })
      return paths[0] || ''
    })
  }

  async updateRequestMetadata(requestId: string, metadata: { note?: string; color?: string }): Promise<any> {
    return this.call('requests.updateMetadata', () => {
      if (!this.adapter.updateRequestMetadata) throw new Error(i18n.global.t('common.api.noUpdateMetadata'))
      return this.adapter.updateRequestMetadata(requestId, metadata)
    })
  }

  async enableIntercept(): Promise<any> {
    return this.call('intercept.enable', () => this.adapter.enableIntercept())
  }

  async disableIntercept(): Promise<any> {
    return this.call('intercept.disable', () => this.adapter.disableIntercept())
  }

  async toggleIntercept(enabled: boolean): Promise<any> {
    return enabled ? this.enableIntercept() : this.disableIntercept()
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return this.call('intercept.status', () => this.adapter.getInterceptStatus())
  }

  async forwardInterceptedRequest(requestId: string, bodyDecoded?: boolean): Promise<any> {
    return this.call('intercept.forward', () => this.adapter.forwardRequest(requestId, bodyDecoded))
  }

  async dropInterceptedRequest(requestId: string): Promise<any> {
    return this.call('intercept.drop', () => this.adapter.dropRequest(requestId))
  }

  async modifyInterceptedRequest(requestId: string, modifications: any): Promise<any> {
    return this.call('intercept.modify', () => this.adapter.modifyRequest(requestId, modifications))
  }

  async handleInterceptedRequest(requestId: string | number, action: 'forward' | 'drop'): Promise<any> {
    return action === 'forward'
      ? this.forwardInterceptedRequest(String(requestId))
      : this.dropInterceptedRequest(String(requestId))
  }

  async forwardAllInterceptedRequests(): Promise<any> {
    return this.call('intercept.forwardAll', () => this.adapter.forwardAllRequests())
  }

  async dropAllInterceptedRequests(): Promise<any> {
    return this.call('intercept.dropAll', () => this.adapter.dropAllRequests())
  }

  async getInterceptQueue(): Promise<any[]> {
    return this.call('intercept.queue', () => this.adapter.getInterceptQueue())
  }

  async resetSequenceNumbers(): Promise<void> {
    await this.call('sequence.reset', () => this.adapter.resetSequenceNumbers())
  }

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    return this.call('replay.request', () => this.adapter.replayRequestWithConfig(request, config))
  }

  async getReplayHistory(params?: { project_id?: number; limit?: number; offset?: number }): Promise<any[]> {
    return this.call('replay.history', () => this.adapter.getReplayHistory(params))
  }

  async listSiteMap(): Promise<SiteMapHost[]> {
    return this.call('sitemap.list', async () => {
      if (!this.adapter.listSiteMap) throw new Error(i18n.global.t('common.api.noSiteMap'))
      const result = await this.adapter.listSiteMap()
      if (!Array.isArray(result)) throw new Error(i18n.global.t('common.api.siteMapNotArray'))
      return result
    })
  }

  async listSiteMapRequests(
    host: string,
    pathPrefix?: string,
    limit: number = 500
  ): Promise<SiteMapRequest[]> {
    return this.call('sitemap.requests', async () => {
      if (!this.adapter.listSiteMapRequests) throw new Error(i18n.global.t('common.api.noSiteMapRequests'))
      const result = await this.adapter.listSiteMapRequests(host, pathPrefix, limit)
      if (!Array.isArray(result)) throw new Error(i18n.global.t('common.api.siteMapReqNotArray'))
      return result
    })
  }

  async getStatistics(): Promise<any> {
    return this.call('system.statistics', () => this.adapter.getStatistics())
  }


  async getSystemInfo(): Promise<any> {
    return this.call('system.info', () => this.adapter.getSystemInfo?.() ?? Promise.resolve(null))
  }

  async getAppVersion(): Promise<string | null> {
    return this.call('system.appVersion', () => this.adapter.getAppVersion?.() ?? Promise.resolve(null))
  }

  onRequestCaptured(callback: (data: any) => void): void {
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

  onReconnected(callback: () => void): void {
    this.adapter.on('reconnected', callback)
  }

  offEvent(event: string, callback?: Function): void {
    this.adapter.off(event, callback)
  }

  get isConnected(): boolean {
    return this.adapter.isConnected()
  }

  async connect(): Promise<void> {
    await this.adapter.connect()
  }

  disconnect(): void {
    this.adapter.disconnect()
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const ipcApiService = new IPCApiService()
export { ipcApiService as apiService }
