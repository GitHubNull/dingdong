import type { CommunicationAdapter } from './communicationAdapter'
import type {
  FileFilter,
  FilterMatchValidation,
  FilterResult,
  FilterScript,
  MatchFilterPayload,
  ProxyListenerConfig,
  RequestFilterOperationConfig,
  RequestItem
} from './apiTypes'
import { mapFilterResult } from './filterResultMapper'
import { convertToRequestItem } from './requestItemMapper'
import { createReplayRequestData, mapReplayHistory } from './replayMapper'
import { dispatchAdapterCall } from './adapterDispatch'
import {
  mapSiteMapHost,
  mapSiteMapRequest,
  type SiteMapHost,
  type SiteMapRequest
} from './sitemapTypes'
import { WebDebugTransport } from './webDebugTransport'
import { PipelineWebDebugBase } from './pipelineWebDebugBase'
import { normalizeProxyQrPayload, type ProxyQrPayload } from './mobileTypes'
import type { InterceptConfig } from './interceptTypes'
import { WEB_DEBUG_EVENT_MAP } from './webDebugEventMap'
import { i18n } from '@/i18n'

export class WebDebugAdapter extends PipelineWebDebugBase implements CommunicationAdapter {
  private readonly transport: WebDebugTransport
  private readonly eventListeners = new Map<string, Function[]>()

  protected pluginTransport(): WebDebugTransport { return this.transport }

  wsTransport(): WebDebugTransport {
    return this.transport
  }

  constructor() {
    super()
    this.transport = new WebDebugTransport(
      (event, payload) => this.handleTransportEvent(event, payload),
      () => this.emit('reconnected', null)
    )
  }

  async connect(): Promise<void> {
    await this.transport.connect()
  }

  disconnect(): void {
    this.transport.disconnect()
    this.eventListeners.clear()
  }

  isConnected(): boolean {
    return this.transport.isConnected()
  }

  startProxy(port?: number): Promise<any> {
    return this.transport.invoke('start_proxy', port === undefined ? {} : { port })
  }

  stopProxy(): Promise<any> {
    return this.transport.invoke('stop_proxy')
  }

  getProxyStatus(): Promise<any> {
    return this.transport.invoke('get_proxy_status')
  }

  restartProxy(port?: number): Promise<any> {
    return this.transport.invoke('restart_proxy', port === undefined ? {} : { port })
  }

  getProxyConfig(): Promise<any> {
    return this.transport.invoke('get_proxy_config')
  }

  saveProxyListeners(listeners: ProxyListenerConfig[]): Promise<any> {
    return this.transport.invoke('save_proxy_listeners', { listeners })
  }

  async getRequests(options?: any): Promise<RequestItem[]> {
    const rows = await this.transport.invoke<any[]>('get_requests', {
      limit: options?.limit || 100,
      offset: options?.offset || 0
    })
    return Array.isArray(rows) ? rows.map(convertToRequestItem) : []
  }

  async getRequest(id: string): Promise<RequestItem | null> {
    const numericId = Number(id)
    if (!Number.isFinite(numericId)) return null
    const result = await this.transport.invoke('get_request', { id: numericId })
    return result ? convertToRequestItem(result) : null
  }

  deleteRequests(ids: string[]): Promise<any> {
    const numericIds = ids.map(Number).filter((id) => Number.isFinite(id))
    return this.transport.invoke('delete_requests', { ids: numericIds })
  }

  clearRequests(): Promise<any> {
    return this.transport.invoke('clear_requests')
  }

  async filterRequests(
    operationId: string,
    ids: string[],
    config: RequestFilterOperationConfig
  ): Promise<FilterResult> {
    const result = await this.transport.invoke('filter_requests', {
      operation_id: operationId,
      ids: ids.map(Number).filter(Number.isFinite),
      config
    })
    return mapFilterResult(result)
  }

  cancelRequestFilter(operationId: string): Promise<void> {
    return this.transport.invoke('cancel_request_filter', { operation_id: operationId })
  }

  validateFilterMatchConfig(matchConfig: MatchFilterPayload): Promise<FilterMatchValidation> {
    return this.transport.invoke('validate_filter_match_config', { match_config: matchConfig })
  }

  getFilterScriptLibrary(): Promise<FilterScript[]> {
    return this.transport.invoke('get_filter_script_library')
  }

  upsertFilterScript(script: FilterScript): Promise<FilterScript> {
    return this.transport.invoke('upsert_filter_script', { script })
  }

  setFilterScriptEnabled(id: string, enabled: boolean): Promise<FilterScript[]> {
    return this.transport.invoke('set_filter_script_enabled', { id, enabled })
  }

  deleteFilterScript(id: string): Promise<boolean> {
    return this.transport.invoke('delete_filter_script', { id })
  }

  loadFilterScriptFile(path: string): Promise<FilterScript> {
    return this.transport.invoke('load_filter_script_file', { path })
  }

  readClipboardText(): Promise<string> {
    return this.transport.invoke('read_clipboard_text')
  }

  readTextFile(path: string): Promise<string> {
    return this.transport.invoke('read_text_file', { path })
  }

  async openFile(options?: { filters?: FileFilter[] }): Promise<string[]> {
    const path = await this.transport.invoke<string>('open_file_dialog', {
      filters: options?.filters ?? null
    })
    return path ? [path] : []
  }

  enableIntercept(): Promise<any> {
    return this.transport.invoke('enable_intercept')
  }

  disableIntercept(): Promise<any> {
    return this.transport.invoke('disable_intercept')
  }

  replayRequest(request: any, config?: any): Promise<any> {
    return this.replayRequestWithConfig(request, config || {})
  }

  replayRequestWithConfig(request: any, config: any): Promise<any> {
    return this.transport.invoke('replay_request', {
      request_data: createReplayRequestData(request, config)
    })
  }

  getInterceptStatus(): Promise<{ enabled: boolean }> {
    return this.transport.invoke('get_intercept_status')
  }

  async resetSequenceNumbers(): Promise<void> {}

  getStatistics(): Promise<any> {
    return this.transport.invoke('get_statistics')
  }

  getCACertificateInfo(): Promise<any> {
    return this.transport.invoke('get_ca_certificate_info')
  }

  installCACertificate(): Promise<any> {
    return this.transport.invoke('install_ca_certificate')
  }

  getSystemInfo(): Promise<any> {
    return this.transport.invoke('get_system_info')
  }

  getLanAddresses(): Promise<string[]> {
    return this.transport.invoke('get_lan_addresses')
  }

  async getProxyQrPayload(): Promise<ProxyQrPayload> {
    return normalizeProxyQrPayload(await this.transport.invoke('get_proxy_qr_payload'))
  }

  getCaPem(): Promise<string> {
    return this.transport.invoke('get_ca_pem')
  }

  openUrl(url: string): Promise<void> {
    return this.transport.invoke('open_url', { url })
  }

  async getInterceptConfig(): Promise<InterceptConfig> {
    return this.transport.invoke<InterceptConfig>('get_intercept_config')
  }

  async getInterceptQueue(): Promise<any[]> {
    const queue = await this.transport.invoke<any[]>('get_intercept_queue')
    return Array.isArray(queue) ? queue : []
  }

  updateRequestMetadata(
    requestId: string,
    metadata: { note?: string; color?: string }
  ): Promise<any> {
    return this.transport.invoke('update_request_metadata', {
      id: Number(requestId),
      note: metadata.note ?? null,
      color: metadata.color ?? null
    })
  }

  async getReplayHistory(params?: any): Promise<any[]> {
    const history = await this.transport.invoke<any[]>('get_replay_history', {
      limit: params?.limit || 100,
      offset: params?.offset || 0
    })
    return mapReplayHistory(history)
  }

  async listSiteMap(): Promise<SiteMapHost[]> {
    const rows = await this.transport.invoke<any[]>('list_site_map', {})
    if (!Array.isArray(rows)) return []
    return rows.map(mapSiteMapHost)
  }

  async listSiteMapRequests(
    host: string,
    pathPrefix?: string,
    limit: number = 500
  ): Promise<SiteMapRequest[]> {
    const rows = await this.transport.invoke<any[]>('list_site_map_requests', {
      host,
      path_prefix: pathPrefix ?? null,
      limit
    })
    if (!Array.isArray(rows)) return []
    return rows.map(mapSiteMapRequest)
  }

  async saveBinaryFile(
    data: Uint8Array,
    options: { defaultPath: string; filters?: FileFilter[] }
  ): Promise<string> {
    const filename = options.defaultPath || 'dingdong-export'
    const url = URL.createObjectURL(new Blob([data]))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    return filename
  }

  async copyImageToClipboard(png: Uint8Array): Promise<void> {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      throw new Error(i18n.global.t('common.api.browserNoCopyImage'))
    }
    const blob = new Blob([png], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }

  async stitchPngChunks(chunks: Uint8Array[]): Promise<Uint8Array> {
    const bitmaps = await Promise.all(chunks.map(async (chunk) => {
      const blob = new Blob([chunk], { type: 'image/png' })
      return createImageBitmap(blob)
    }))
    const width = bitmaps[0]?.width ?? 0
    const height = bitmaps.reduce((sum, bitmap) => sum + bitmap.height, 0)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable for screenshot stitching')
    let y = 0
    for (const bitmap of bitmaps) {
      context.drawImage(bitmap, 0, y)
      y += bitmap.height
      bitmap.close()
    }
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('canvas encode failed for screenshot stitching')
    return new Uint8Array(await blob.arrayBuffer())
  }

  async call(method: string, params?: any): Promise<any> {
    return dispatchAdapterCall(this, method, params)
  }

  on(event: string, callback: Function): void {
    const listeners = this.eventListeners.get(event) || []
    listeners.push(callback)
    this.eventListeners.set(event, listeners)
  }

  off(event: string, callback?: Function): void {
    if (!callback) {
      this.eventListeners.set(event, [])
      return
    }
    const listeners = this.eventListeners.get(event) || []
    this.eventListeners.set(event, listeners.filter((item) => item !== callback))
  }

  private handleTransportEvent(event: string, payload: unknown): void {
    const mapped = WEB_DEBUG_EVENT_MAP[event]
    if (mapped) this.emit(mapped, payload)
  }

  private emit(event: string, payload: unknown): void {
    for (const callback of this.eventListeners.get(event) || []) {
      try {
        callback(payload)
      } catch (error) {
        console.error(`Web debug event listener failed for ${event}:`, error)
      }
    }
  }
}
