import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { Image } from '@tauri-apps/api/image'
import { writeImage } from '@tauri-apps/plugin-clipboard-manager'
import type { FileFilter, ProxyListenerConfig, RequestItem } from './apiTypes'
import { convertToRequestItem } from './requestItemMapper'
import {
  mapSiteMapHost,
  mapSiteMapRequest,
  type SiteMapHost,
  type SiteMapRequest
} from './sitemapTypes'
import { createReplayRequestData, mapReplayHistory } from './replayMapper'
import { bytesToBase64 } from '../../utils/encoding'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { invokeStitchPngChunks } from './pngStitch'

type EventCallback = (data: any) => void

const EVENT_NAMES = [
  'request:captured',
  'response:captured',
  'proxy:statusChanged',
  'intercept:statusChanged',
  'intercept:queueUpdated',
  'request:updated',
  'plugin:statusChanged',
  'plugin:output',
  'plugin:finding',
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

  async startProxy(port?: number): Promise<any> {
    return invoke('start_proxy', port === undefined ? {} : { port })
  }

  async stopProxy(): Promise<any> {
    return invoke('stop_proxy')
  }

  async getProxyStatus(): Promise<any> {
    return invoke('get_proxy_status')
  }

  async restartProxy(port?: number): Promise<any> {
    return invoke('restart_proxy', port === undefined ? {} : { port })
  }

  async getProxyConfig(): Promise<any> {
    return invoke('get_proxy_config')
  }

  async saveProxyListeners(listeners: ProxyListenerConfig[]): Promise<any> {
    return invoke('save_proxy_listeners', { listeners })
  }

  async getCACertificateInfo(): Promise<any> {
    return invoke('get_ca_certificate_info')
  }

  async installCACertificate(): Promise<any> {
    return invoke('install_ca_certificate')
  }

  async getRequests(limit: number = 100, offset: number = 0): Promise<RequestItem[]> {
    const rows = await invoke<any[]>('get_requests', { limit, offset })
    if (!Array.isArray(rows)) return []
    return rows.map((row) => this.convertToRequestItem(row))
  }

  async getRequest(id: string): Promise<RequestItem | null> {
    const numericId = Number(id)
    if (!Number.isFinite(numericId)) return null
    const result = await invoke<any>('get_request', { id: numericId })
    return result ? this.convertToRequestItem(result) : null
  }

  async deleteRequests(ids: string[]): Promise<any> {
    const numericIds = ids
      .map((id) => Number(id))
      .filter((id): id is number => Number.isFinite(id))
    return invoke('delete_requests', { ids: numericIds })
  }

  async clearAllRequests(): Promise<any> {
    return invoke('clear_requests')
  }

  async getRequestCount(): Promise<number> {
    return invoke<number>('get_request_count')
  }

  async updateRequestMetadata(id: string, metadata: { note?: string; color?: string }): Promise<any> {
    return invoke('update_request_metadata', {
      id: Number(id),
      note: metadata.note ?? null,
      color: metadata.color ?? null,
    })
  }

  async enableIntercept(): Promise<any> {
    return invoke('enable_intercept')
  }

  async disableIntercept(): Promise<any> {
    return invoke('disable_intercept')
  }

  async getInterceptStatus(): Promise<{ enabled: boolean }> {
    return invoke('get_intercept_status')
  }

  async forwardInterceptedRequest(requestId: string, bodyDecoded?: boolean): Promise<any> {
    return invoke('forward_intercepted_request', {
      requestId,
      bodyDecoded: bodyDecoded ?? null
    })
  }

  async dropInterceptedRequest(requestId: string): Promise<any> {
    return invoke('drop_intercepted_request', { requestId })
  }

  async modifyInterceptedRequest(requestId: string, modifications: any): Promise<any> {
    return invoke('modify_intercepted_request', { requestId, modifications })
  }

  async getInterceptQueue(): Promise<any[]> {
    const queue = await invoke<any[]>('get_intercept_queue')
    return Array.isArray(queue) ? queue : []
  }

  async forwardAllRequests(): Promise<any> {
    const queue = await this.getInterceptQueue()
    for (const item of queue) {
      if (item?.id) await this.forwardInterceptedRequest(String(item.id))
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    const queue = await this.getInterceptQueue()
    for (const item of queue) {
      if (item?.id) await this.dropInterceptedRequest(String(item.id))
    }
    return { success: true }
  }

  async forwardAllInterceptedRequests(): Promise<any> {
    return this.forwardAllRequests()
  }

  async dropAllInterceptedRequests(): Promise<any> {
    return this.dropAllRequests()
  }

  async replayRequestWithConfig(request: any, config: any): Promise<any> {
    const requestData = createReplayRequestData(request, config)
    return invoke('replay_request', { requestData })
  }


  async resetSequenceNumbers(): Promise<void> {}

  async getReplayHistory(limit: number = 100, offset: number = 0): Promise<any[]> {
    const history = await invoke<any[]>('get_replay_history', { limit, offset })
    return mapReplayHistory(history)
  }

  async listSiteMap(): Promise<SiteMapHost[]> {
    const rows = await invoke<any[]>('list_site_map')
    if (!Array.isArray(rows)) return []
    return rows.map(mapSiteMapHost)
  }

  async listSiteMapRequests(
    host: string,
    pathPrefix?: string,
    limit: number = 500
  ): Promise<SiteMapRequest[]> {
    const rows = await invoke<any[]>('list_site_map_requests', {
      host,
      pathPrefix: pathPrefix ?? null,
      limit
    })
    if (!Array.isArray(rows)) return []
    return rows.map(mapSiteMapRequest)
  }

  async openFileDialog(filters?: FileFilter[]): Promise<string[]> {
    const result = await invoke<string>('open_file_dialog', {
      filters: filters ?? null
    })
    return result ? [result] : []
  }

  async saveFileDialog(_data: string, options?: any): Promise<string> {
    const defaultName = options?.defaultPath || 'export.json'
    return invoke<string>('save_file_dialog', {
      defaultFilename: defaultName,
      filters: options?.filters ?? null
    })
  }

  async saveBinaryFile(
    data: Uint8Array,
    options: { defaultPath: string; filters?: FileFilter[] }
  ): Promise<string> {
    const path = await this.saveFileDialog('', options)
    if (!path) return ''
    await invoke('write_binary_file', { path, dataBase64: bytesToBase64(data) })
    return path
  }

  async copyImageToClipboard(png: Uint8Array): Promise<void> {
    const image = await Image.fromBytes(png)
    try {
      await writeImage(image)
    } finally {
      await image.close()
    }
  }

  async stitchPngChunks(chunks: Uint8Array[]): Promise<Uint8Array> {
    return invokeStitchPngChunks(chunks)
  }

  async exportFile(_data: any, format: string): Promise<string> {
    return this.saveFileDialog('', { defaultPath: buildTimestampedFileName('dingdong-export', format) })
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
    return invoke('get_statistics')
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

  onRequestUpdated(callback: EventCallback): void {
    this.addEventListener('request:updated', callback)
  }

  onPluginStatusChanged(callback: EventCallback): void {
    this.addEventListener('plugin:statusChanged', callback)
  }

  onPluginOutput(callback: EventCallback): void {
    this.addEventListener('plugin:output', callback)
  }

  onPluginFinding(callback: EventCallback): void {
    this.addEventListener('plugin:finding', callback)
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
