import type { CommunicationAdapter } from './communicationAdapter'
import type { FileFilter, ProxyListenerConfig, RequestItem } from './apiTypes'
import { convertToRequestItem } from './requestItemMapper'
import { createReplayRequestData, mapReplayHistory } from './replayMapper'
import { WebDebugTransport } from './webDebugTransport'

const EVENT_MAP: Record<string, string> = {
  'request:captured': 'requestCaptured',
  'response:captured': 'responseCaptured',
  'proxy:statusChanged': 'proxyStatus',
  'intercept:statusChanged': 'interceptStatusChanged',
  'intercept:queueUpdated': 'interceptQueueUpdated'
}

export class WebDebugAdapter implements CommunicationAdapter {
  private readonly transport: WebDebugTransport
  private readonly eventListeners = new Map<string, Function[]>()

  constructor() {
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

  enableIntercept(): Promise<any> {
    return this.transport.invoke('enable_intercept')
  }

  disableIntercept(): Promise<any> {
    return this.transport.invoke('disable_intercept')
  }

  forwardRequest(requestId: string): Promise<any> {
    return this.transport.invoke('forward_intercepted_request', { request_id: requestId })
  }

  dropRequest(requestId: string): Promise<any> {
    return this.transport.invoke('drop_intercepted_request', { request_id: requestId })
  }

  modifyRequest(requestId: string, modifications: any): Promise<any> {
    return this.transport.invoke('modify_intercepted_request', {
      request_id: requestId,
      modifications
    })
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

  async forwardAllRequests(): Promise<any> {
    const queue = await this.getInterceptQueue()
    for (const item of queue) {
      if (item.id) await this.forwardRequest(String(item.id))
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    const queue = await this.getInterceptQueue()
    for (const item of queue) {
      if (item.id) await this.dropRequest(String(item.id))
    }
    return { success: true }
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

  openUrl(url: string): Promise<void> {
    return this.transport.invoke('open_url', { url })
  }

  async getInterceptRules(): Promise<any[]> {
    const rules = await this.transport.invoke<any[]>('get_intercept_rules')
    return Array.isArray(rules) ? rules : []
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
      throw new Error('当前浏览器不支持写入图片剪贴板')
    }
    const blob = new Blob([png], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }

  async call(method: string, params?: any): Promise<any> {
    switch (method) {
      case 'proxy.start': return this.startProxy(params?.port)
      case 'proxy.stop': return this.stopProxy()
      case 'proxy.getStatus': return this.getProxyStatus()
      case 'proxy.getConfig': return this.getProxyConfig()
      case 'proxy.saveListeners': return this.saveProxyListeners(params?.listeners ?? [])
      case 'requests.list': return this.getRequests(params)
      case 'requests.get': return this.getRequest(params?.id)
      case 'requests.delete': return this.deleteRequests(params?.ids)
      case 'requests.clear': return this.clearRequests()
      case 'intercept.enable': return this.enableIntercept()
      case 'intercept.disable': return this.disableIntercept()
      case 'intercept.getQueue': return this.getInterceptQueue()
      case 'replay.getHistory': return this.getReplayHistory(params)
      default: throw new Error(`Unknown method: ${method}`)
    }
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
    const mapped = EVENT_MAP[event]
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
