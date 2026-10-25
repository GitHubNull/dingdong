import { DirectIPCClient, createDirectIPCClient } from './directIPCClient'
import { EnvironmentDetector } from './environmentDetector'
import type { WebSocketMessage, HttpTransaction, ProxyStats } from './types'

// IPC Manager that replaces WebSocket Manager
export class IPCManager {
  private client: DirectIPCClient | null = null
  private messageQueue: WebSocketMessage[] = []
  private maxQueueSize = 1000
  private eventListeners: Map<string, Function[]> = new Map()

  constructor(client?: DirectIPCClient) {
    // Delay client creation until needed
    if (client) {
      this.client = client
      this.setupEventHandlers()
    }
  }

  private ensureClient(): DirectIPCClient {
    if (!this.client) {
      // Only create client if in appropriate environment
      if (EnvironmentDetector.isIPCAvailable()) {
        this.client = createDirectIPCClient()
        this.setupEventHandlers()
      } else {
        throw new Error('IPC not available in current environment')
      }
    }
    return this.client
  }

  // Setup event handlers
  private setupEventHandlers(): void {
    if (!this.client) return
    
    // Forward all client events to manager listeners
    this.client.on('open', () => {
      this.emitEvent('open')
    })

    this.client.on('close', (event: { code: number; reason: string }) => {
      this.emitEvent('close', event)
    })

    this.client.on('error', (error: Error) => {
      this.emitEvent('error', error)
    })

    this.client.on('message', (message: WebSocketMessage) => {
      // Add message to queue
      this.messageQueue.push(message)
      
      // Limit queue size
      if (this.messageQueue.length > this.maxQueueSize) {
        this.messageQueue.shift()
      }

      this.emitEvent('message', message)
    })

    // Forward specific event types
    this.client.on('requestCaptured', (transaction: HttpTransaction) => {
      this.emitEvent('requestCaptured', transaction)
    })

    this.client.on('responseCaptured', (data: unknown) => {
      this.emitEvent('responseCaptured', data)
    })

    this.client.on('proxyStatus', (stats: ProxyStats) => {
      this.emitEvent('proxyStatus', stats)
    })

    this.client.on('interceptStatusChanged', (enabled: boolean) => {
      this.emitEvent('interceptStatusChanged', enabled)
    })

    this.client.on('requestIntercepted', (request: unknown) => {
      this.emitEvent('requestIntercepted', request)
    })

    this.client.on('interceptQueueUpdated', (queue: unknown[]) => {
      this.emitEvent('interceptQueueUpdated', queue)
    })
  }

  // Connect to IPC backends
  async connect(): Promise<void> {
    try {
      await this.ensureClient().connect()
      console.log('IPC Manager connected successfully')
    } catch (error) {
      console.error('IPC Manager connection failed:', error)
      throw error
    }
  }

  // Disconnect from IPC backends
  disconnect(): void {
    this.ensureClient().disconnect()
    console.log('IPC Manager disconnected')
  }

  // Get connection status
  get isConnected(): boolean {
    return this.ensureClient().isConnected
  }

  // Get ready state
  get readyState(): number {
    return this.ensureClient().readyState
  }

  // Proxy control methods
  async startProxy(port: number): Promise<any> {
    return this.ensureClient().startProxy(port)
  }

  async stopProxy(): Promise<any> {
    return this.ensureClient().stopProxy()
  }

  async getProxyStatus(): Promise<any> {
    return this.ensureClient().getProxyStatus()
  }

  async restartProxy(port: number): Promise<any> {
    return this.ensureClient().restartProxy(port)
  }

  // Request management methods
  async getRequests(options?: any): Promise<any> {
    return this.ensureClient().getRequests(options)
  }

  async getRequest(id: string): Promise<any> {
    return this.ensureClient().getRequest(id)
  }

  async deleteRequests(ids: string[]): Promise<any> {
    return this.ensureClient().deleteRequests(ids)
  }

  async exportRequests(format: string): Promise<any> {
    return this.ensureClient().exportRequests(format)
  }

  async clearRequests(): Promise<any> {
    return this.ensureClient().clearRequests()
  }

  // Intercept control methods
  async enableIntercept(): Promise<any> {
    return this.ensureClient().enableIntercept()
  }

  async disableIntercept(): Promise<any> {
    return this.ensureClient().disableIntercept()
  }

  async forwardRequest(requestId: string): Promise<any> {
    return this.ensureClient().forwardRequest(requestId)
  }

  async dropRequest(requestId: string): Promise<any> {
    return this.ensureClient().dropRequest(requestId)
  }

  async modifyRequest(requestId: string, modifications: any): Promise<any> {
    return this.ensureClient().modifyRequest(requestId, modifications)
  }

  // Window control methods
  async minimizeWindow(): Promise<boolean> {
    return this.ensureClient().minimizeWindow()
  }

  async maximizeWindow(): Promise<boolean> {
    return this.ensureClient().maximizeWindow()
  }

  async closeWindow(): Promise<boolean> {
    return this.ensureClient().closeWindow()
  }

  // Application control methods
  async quitApp(): Promise<boolean> {
    return this.ensureClient().quitApp()
  }

  async restartApp(): Promise<boolean> {
    return this.ensureClient().restartApp()
  }

  async getAppVersion(): Promise<string> {
    return this.ensureClient().getAppVersion()
  }

  // File operations
  async openFile(options?: any): Promise<string[]> {
    return this.ensureClient().openFile(options)
  }

  async saveFile(data: string, options?: any): Promise<string> {
    return this.ensureClient().saveFile(data, options)
  }

  async exportFile(data: any, format: string): Promise<string> {
    return this.ensureClient().exportFile(data, format)
  }

  // System operations
  async getSystemInfo(): Promise<any> {
    return this.ensureClient().getSystemInfo()
  }

  async backupData(path?: string): Promise<any> {
    return this.ensureClient().backupData(path)
  }

  async restoreData(path: string): Promise<any> {
    return this.ensureClient().restoreData(path)
  }

  // Subscribe to specific message types
  subscribe<T>(type: string, callback: (data: T) => void): void {
    this.on('message', (message: WebSocketMessage) => {
      if (message.type === type) {
        callback(message.data as T)
      }
    })
  }

  // Get message history
  getMessageHistory(type?: string): WebSocketMessage[] {
    if (type) {
      return this.messageQueue.filter(msg => msg.type === type)
    }
    return [...this.messageQueue]
  }

  // Clear message history
  clearMessageHistory(): void {
    this.messageQueue = []
  }

  // Set maximum queue size
  setMaxQueueSize(size: number): void {
    this.maxQueueSize = size
    
    // Truncate existing queue if needed
    if (this.messageQueue.length > size) {
      this.messageQueue = this.messageQueue.slice(-size)
    }
  }

  // Event management
  on(event: string, listener: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(listener)
  }

  off(event: string, listener?: Function): void {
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
        console.error(`Error in IPC Manager event listener for ${event}:`, error)
      }
    })
  }

  // Set reconnect options
  setReconnectOptions(maxAttempts: number, delay: number): void {
    this.ensureClient().setReconnectOptions(maxAttempts, delay)
  }

  // Get detailed status
  getDetailedStatus(): any {
    return {
      connected: this.isConnected,
      readyState: this.readyState,
      messageQueueSize: this.messageQueue.length,
      maxQueueSize: this.maxQueueSize,
      eventListeners: Object.fromEntries(
        Array.from(this.eventListeners.entries()).map(([event, listeners]) => [event, listeners.length])
      ),
      clientType: 'DirectIPC'
    }
  }

  // Test connection
  async testConnection(): Promise<boolean> {
    try {
      await this.getProxyStatus()
      return true
    } catch (error) {
      console.error('IPC connection test failed:', error)
      return false
    }
  }

  // Force reconnect
  async forceReconnect(): Promise<void> {
    console.log('Force reconnecting IPC Manager...')
    this.disconnect()
    
    // Wait a bit before reconnecting
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    await this.connect()
  }

  // Get connection metrics
  getConnectionMetrics(): any {
    return {
      type: 'IPC',
      connected: this.isConnected,
      readyState: this.readyState,
      messagesReceived: this.messageQueue.length,
      eventListenersCount: Array.from(this.eventListeners.values()).reduce((sum, listeners) => sum + listeners.length, 0),
      lastMessage: this.messageQueue.length > 0 ? this.messageQueue[this.messageQueue.length - 1] : null
    }
  }
}

// Default IPC manager instance
export const ipcManager = new IPCManager()

// Export for compatibility with existing WebSocket manager
export { ipcManager as wsManager }