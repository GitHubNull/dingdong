import type { 
  WebSocketMessage, 
  HttpTransaction,
  ProxyStats 
} from './types'

// Direct IPC Client that replaces WebSocket client
export class DirectIPCClient {
  private electronAPI: any
  private golangAPI: any
  private eventListeners: Map<string, Function[]> = new Map()
  private connected = false
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 2000

  constructor() {
    // Get the APIs exposed by preload script
    this.electronAPI = (window as any).electronAPI
    this.golangAPI = (window as any).golangAPI
    
    if (!this.electronAPI || !this.golangAPI) {
      throw new Error('IPC APIs not available - make sure preload script is loaded')
    }

    // Initialize event listeners map
    this.eventListeners.set('open', [])
    this.eventListeners.set('close', [])
    this.eventListeners.set('error', [])
    this.eventListeners.set('message', [])
    this.eventListeners.set('requestCaptured', [])
    this.eventListeners.set('responseCaptured', [])
    this.eventListeners.set('proxyStatus', [])
    this.eventListeners.set('interceptStatusChanged', [])
    this.eventListeners.set('requestIntercepted', [])
    this.eventListeners.set('interceptQueueUpdated', [])
  }

  // Connect to both Electron and Golang
  async connect(): Promise<void> {
    try {
      console.log('Connecting to IPC backends...')
      
      // Connect to Golang backend via Unix socket
      const golangConnected = await this.golangAPI.connect()
      if (!golangConnected) {
        throw new Error('Failed to connect to Golang backend')
      }

      // Set up event listeners for real-time data from Golang
      this.setupGolangEventListeners()
      
      // Set up event listeners for system events from Electron
      this.setupElectronEventListeners()

      this.connected = true
      this.reconnectAttempts = 0
      
      console.log('Successfully connected to IPC backends')
      this.emitEvent('open')
      
    } catch (error) {
      console.error('Failed to connect to IPC backends:', error)
      this.emitEvent('error', error)
      
      // Attempt reconnect
      this.scheduleReconnect()
      throw error
    }
  }

  // Disconnect from both backends
  disconnect(): void {
    console.log('Disconnecting from IPC backends...')
    
    this.connected = false
    
    // Disconnect from Golang
    if (this.golangAPI) {
      this.golangAPI.disconnect()
    }
    
    // Remove all event listeners
    this.removeAllGolangListeners()
    this.removeAllElectronListeners()
    
    this.emitEvent('close', { code: 1000, reason: 'Manual disconnect' })
    console.log('Disconnected from IPC backends')
  }

  // Check if connected
  get isConnected(): boolean {
    return this.connected && this.golangAPI?.isConnected()
  }

  // Get connection ready state (WebSocket-compatible)
  get readyState(): number {
    if (this.isConnected) {
      return 1 // OPEN
    } else if (this.reconnectAttempts > 0 && this.reconnectAttempts <= this.maxReconnectAttempts) {
      return 0 // CONNECTING
    } else {
      return 3 // CLOSED
    }
  }

  // Setup Golang event listeners for real-time data
  private setupGolangEventListeners(): void {
    // Request captured events
    this.golangAPI.onRequestCaptured((data: any) => {
      const transaction = this.convertToHttpTransaction(data)
      this.emitEvent('requestCaptured', transaction)
      this.emitEvent('message', {
        type: 'new_request',
        data: transaction,
        timestamp: new Date(),
        id: this.generateId()
      })
    })

    // Response captured events
    this.golangAPI.onResponseCaptured((data: any) => {
      const responseData = this.convertResponseData(data)
      this.emitEvent('responseCaptured', responseData)
      this.emitEvent('message', {
        type: 'new_response',
        data: responseData,
        timestamp: new Date(),
        id: this.generateId()
      })
    })

    // Proxy status changed events
    this.golangAPI.onProxyStatusChanged((status: any) => {
      const proxyStats = this.convertToProxyStats(status)
      this.emitEvent('proxyStatus', proxyStats)
      this.emitEvent('message', {
        type: 'proxy_status',
        data: proxyStats,
        timestamp: new Date(),
        id: this.generateId()
      })
    })

    // Intercept status changed events
    this.golangAPI.onInterceptStatusChanged((enabled: boolean) => {
      this.emitEvent('interceptStatusChanged', enabled)
      this.emitEvent('message', {
        type: 'intercept_status_changed',
        data: { enabled },
        timestamp: new Date(),
        id: this.generateId()
      })
    })

    // Intercept queue updated events
    this.golangAPI.onInterceptQueueUpdated((queue: any[]) => {
      this.emitEvent('interceptQueueUpdated', queue)
      this.emitEvent('message', {
        type: 'intercept_queue_updated',
        data: queue,
        timestamp: new Date(),
        id: this.generateId()
      })
    })
  }

  // Setup Electron event listeners for system events
  private setupElectronEventListeners(): void {
    // App will quit events
    this.electronAPI.onAppWillQuit((_data: any) => {
      console.log('App will quit, preparing for shutdown...')
      this.emitEvent('close', { code: 1001, reason: 'App shutting down' })
    })

    // Window focus changed events
    this.electronAPI.onWindowFocusChanged((focused: boolean) => {
      console.log('Window focus changed:', focused)
      // You can emit custom events here if needed
    })

    // Menu action events
    this.electronAPI.onMenuAction((action: string) => {
      console.log('Menu action:', action)
      // Handle menu actions if needed
    })

    // Shortcut pressed events
    this.electronAPI.onShortcutPressed((shortcut: string) => {
      console.log('Shortcut pressed:', shortcut)
      // Handle shortcuts if needed
    })
  }

  // Remove all Golang event listeners
  private removeAllGolangListeners(): void {
    if (this.golangAPI) {
      this.golangAPI.removeListener('request-captured')
      this.golangAPI.removeListener('response-captured')
      this.golangAPI.removeListener('proxy-status-changed')
      this.golangAPI.removeListener('intercept-status-changed')
      this.golangAPI.removeListener('intercept-queue-updated')
    }
  }

  // Remove all Electron event listeners
  private removeAllElectronListeners(): void {
    if (this.electronAPI) {
      this.electronAPI.removeAllListeners('app-will-quit')
      this.electronAPI.removeAllListeners('window-focus-changed')
      this.electronAPI.removeAllListeners('menu-action')
      this.electronAPI.removeAllListeners('shortcut-pressed')
    }
  }

  // Proxy control methods (direct to Golang)
  async startProxy(port: number): Promise<any> {
    try {
      return await this.golangAPI.proxyStart(port)
    } catch (error) {
      console.error('Failed to start proxy:', error)
      throw error
    }
  }

  async stopProxy(): Promise<any> {
    try {
      return await this.golangAPI.proxyStop()
    } catch (error) {
      console.error('Failed to stop proxy:', error)
      throw error
    }
  }

  async getProxyStatus(): Promise<any> {
    try {
      return await this.golangAPI.proxyGetStatus()
    } catch (error) {
      console.error('Failed to get proxy status:', error)
      throw error
    }
  }

  async restartProxy(port: number): Promise<any> {
    try {
      return await this.golangAPI.proxyRestart(port)
    } catch (error) {
      console.error('Failed to restart proxy:', error)
      throw error
    }
  }

  // Request management methods (direct to Golang)
  async getRequests(options?: any): Promise<any> {
    try {
      return await this.golangAPI.requestsList(options)
    } catch (error) {
      console.error('Failed to get requests:', error)
      throw error
    }
  }

  async getRequest(id: string): Promise<any> {
    try {
      return await this.golangAPI.requestsGet(id)
    } catch (error) {
      console.error('Failed to get request:', error)
      throw error
    }
  }

  async deleteRequests(ids: string[]): Promise<any> {
    try {
      return await this.golangAPI.requestsDelete(ids)
    } catch (error) {
      console.error('Failed to delete requests:', error)
      throw error
    }
  }

  async exportRequests(format: string): Promise<any> {
    try {
      return await this.golangAPI.requestsExport(format)
    } catch (error) {
      console.error('Failed to export requests:', error)
      throw error
    }
  }

  async clearRequests(): Promise<any> {
    try {
      return await this.golangAPI.requestsClear()
    } catch (error) {
      console.error('Failed to clear requests:', error)
      throw error
    }
  }

  // Intercept control methods (direct to Golang)
  async enableIntercept(): Promise<any> {
    try {
      return await this.golangAPI.interceptEnable()
    } catch (error) {
      console.error('Failed to enable intercept:', error)
      throw error
    }
  }

  async disableIntercept(): Promise<any> {
    try {
      return await this.golangAPI.interceptDisable()
    } catch (error) {
      console.error('Failed to disable intercept:', error)
      throw error
    }
  }

  async forwardRequest(requestId: string): Promise<any> {
    try {
      return await this.golangAPI.interceptForward(requestId)
    } catch (error) {
      console.error('Failed to forward request:', error)
      throw error
    }
  }

  async dropRequest(requestId: string): Promise<any> {
    try {
      return await this.golangAPI.interceptDrop(requestId)
    } catch (error) {
      console.error('Failed to drop request:', error)
      throw error
    }
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    try {
      return await this.golangAPI.interceptModify(requestId, modifications)
    } catch (error) {
      console.error('Failed to modify request:', error)
      throw error
    }
  }

  // Window control methods (via Electron)
  async minimizeWindow(): Promise<boolean> {
    try {
      return await this.electronAPI.windowMinimize()
    } catch (error) {
      console.error('Failed to minimize window:', error)
      return false
    }
  }

  async maximizeWindow(): Promise<boolean> {
    try {
      return await this.electronAPI.windowMaximize()
    } catch (error) {
      console.error('Failed to maximize window:', error)
      return false
    }
  }

  async closeWindow(): Promise<boolean> {
    try {
      return await this.electronAPI.windowClose()
    } catch (error) {
      console.error('Failed to close window:', error)
      return false
    }
  }

  // Application control methods (via Electron)
  async quitApp(): Promise<boolean> {
    try {
      return await this.electronAPI.appQuit()
    } catch (error) {
      console.error('Failed to quit app:', error)
      return false
    }
  }

  async restartApp(): Promise<boolean> {
    try {
      return await this.electronAPI.appRestart()
    } catch (error) {
      console.error('Failed to restart app:', error)
      return false
    }
  }

  async getAppVersion(): Promise<string> {
    try {
      return await this.electronAPI.appGetVersion()
    } catch (error) {
      console.error('Failed to get app version:', error)
      return 'unknown'
    }
  }

  // File operations (via Electron)
  async openFile(options?: any): Promise<string[]> {
    try {
      return await this.electronAPI.fileOpen(options)
    } catch (error) {
      console.error('Failed to open file:', error)
      return []
    }
  }

  async saveFile(data: string, options?: any): Promise<string> {
    try {
      return await this.electronAPI.fileSave(data, options)
    } catch (error) {
      console.error('Failed to save file:', error)
      throw error
    }
  }

  async exportFile(data: any, format: string): Promise<string> {
    try {
      return await this.electronAPI.fileExport(data, format)
    } catch (error) {
      console.error('Failed to export file:', error)
      throw error
    }
  }

  // System operations (via Electron)
  async getSystemInfo(): Promise<any> {
    try {
      return await this.electronAPI.systemGetInfo()
    } catch (error) {
      console.error('Failed to get system info:', error)
      return null
    }
  }

  async backupData(path?: string): Promise<any> {
    try {
      return await this.electronAPI.systemBackupData(path)
    } catch (error) {
      console.error('Failed to backup data:', error)
      throw error
    }
  }

  async restoreData(path: string): Promise<any> {
    try {
      return await this.electronAPI.systemRestoreData(path)
    } catch (error) {
      console.error('Failed to restore data:', error)
      throw error
    }
  }

  // Event management (WebSocket-compatible interface)
  on<K extends keyof WebSocketEvents>(event: K, listener: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(listener)
  }

  off<K extends keyof WebSocketEvents>(event: K, listener?: Function): void {
    if (!this.eventListeners.has(event)) return
    
    const listeners = this.eventListeners.get(event)!
    if (listener) {
      const index = listeners.indexOf(listener)
      if (index > -1) {
        listeners.splice(index, 1)
      }
    } else {
      this.eventListeners.set(event, [])
    }
  }

  private emitEvent(event: string, ...args: any[]): void {
    const listeners = this.eventListeners.get(event) || []
    listeners.forEach(listener => {
      try {
        listener(...args)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    })
  }

  // Schedule reconnect attempt
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached')
      return
    }

    this.reconnectAttempts++
    const delay = this.reconnectDelay * this.reconnectAttempts

    console.log(`Scheduling reconnect in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`)

    setTimeout(() => {
      this.connect().catch(error => {
        console.error('Reconnection failed:', error)
      })
    }, delay)
  }

  // Utility methods for data conversion
  private convertToHttpTransaction(data: any): HttpTransaction {
    const timestamp = new Date(data.timestamp)
    return {
      id: data.id,
      request: {
        id: data.id,
        dataSequence: data.dataSequence || data.display_index || 0,
        method: data.method || 'GET',
        host: data.host || '',
        port: data.port || 80,
        url: data.url || data.path || '',
        statusCode: data.statusCode || 0,
        dateTime: timestamp,
        responseLength: data.responseLength || data.size || 0,
        contentType: data.contentType || 'unknown',
        hasParams: false,
        isModified: data.isModified || false,
        isTLS: data.isTLS || false,
        path: data.path || data.url || '',
        headers: data.headers || {},
        body: data.body,
        timestamp,
        duration: data.duration || 0
      },
      timestamp,
      duration: data.duration || 0
    }
  }

  private convertResponseData(data: any): any {
    return {
      requestId: data.requestId || data.request_id,
      status_code: data.status_code || data.statusCode,
      duration: data.duration,
      body: data.body,
      headers: data.headers,
      content_type: data.content_type || data.contentType
    }
  }

  private convertToProxyStats(status: any): ProxyStats {
    return {
      running: status.running || false,
      port: status.port || 0,
      totalRequests: status.totalRequests || 0,
      activeConnections: status.activeConnections || 0,
      totalBytes: status.totalBytes || 0,
      uptime: status.uptime || 0,
      requestsPerSecond: status.requestsPerSecond || 0,
      avgResponseTime: status.avgResponseTime || 0
    }
  }

  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2)
  }

  // Set reconnect options (WebSocket-compatible)
  setReconnectOptions(maxAttempts: number, delay: number): void {
    this.maxReconnectAttempts = maxAttempts
    this.reconnectDelay = delay
  }
}

// WebSocket Events interface for compatibility
interface WebSocketEvents {
  open: () => void
  close: (event: { code: number; reason: string }) => void
  error: (error: any) => void
  message: (message: WebSocketMessage) => void
  requestCaptured: (transaction: HttpTransaction) => void
  responseCaptured: (data: any) => void
  proxyStatus: (stats: ProxyStats) => void
  interceptStatusChanged: (enabled: boolean) => void
  requestIntercepted: (request: any) => void
  interceptQueueUpdated: (queue: any[]) => void
}

// Factory function to create client instance (delayed initialization)
export function createDirectIPCClient(): DirectIPCClient {
  return new DirectIPCClient()
}

// Lazy singleton instance
let directIPCClientInstance: DirectIPCClient | null = null

export function getDirectIPCClient(): DirectIPCClient {
  if (!directIPCClientInstance) {
    directIPCClientInstance = createDirectIPCClient()
  }
  return directIPCClientInstance
}