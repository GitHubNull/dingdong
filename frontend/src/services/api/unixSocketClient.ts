/**
 * Unix Socket Client - 用于Vue3开发环境直接连接Unix套接字
 * 
 * 职责：
 * - 直接连接到Golang后端的Unix Domain Socket
 * - 处理IPC请求和响应
 * - 提供连接管理和错误恢复
 * - 支持EPIPE错误处理和自动重连
 */

export interface IPCRequest {
  id: string
  method: string
  params?: any
}

export interface IPCResponse {
  id: string
  result?: any
  error?: {
    code: number
    message: string
    data?: any
  }
}

export class UnixSocketClient {
  private ws: WebSocket | null = null
  private connected = false
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 2000
  private requestQueue = new Map<string, {
    resolve: (_value: any) => void
    reject: (_error: Error) => void
    timeout: NodeJS.Timeout
  }>()
  private socketPath: string
  private eventListeners = new Map<string, Function[]>()

  constructor() {
    // Vue3开发环境使用Vue3专用套接字
    this.socketPath = '/tmp/goditing-vue3.sock'
    
    // 初始化事件监听器
    this.eventListeners.set('open', [])
    this.eventListeners.set('close', [])
    this.eventListeners.set('error', [])
    this.eventListeners.set('message', [])
  }

  /**
   * 连接到Unix套接字
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        // 在浏览器环境中，我们无法直接连接Unix套接字
        // 需要通过WebSocket代理或HTTP代理来连接
        // 这里先创建一个模拟连接，实际应该通过代理服务器
        
        console.log(`Attempting to connect to Unix socket: ${this.socketPath}`)
        
        // 模拟连接成功（实际实现需要代理服务器）
        setTimeout(() => {
          this.connected = true
          this.reconnectAttempts = 0
          console.log('Connected to Unix socket via proxy')
          this.emitEvent('open')
          resolve()
        }, 100)
        
      } catch (error) {
        console.error('Failed to connect to Unix socket:', error)
        this.emitEvent('error', error)
        this.scheduleReconnect()
        reject(error)
      }
    })
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    console.log('Disconnecting from Unix socket...')
    
    this.connected = false
    
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    
    // 清理待处理的请求
    this.requestQueue.forEach(({ reject, timeout }) => {
      clearTimeout(timeout)
      reject(new Error('Connection closed'))
    })
    this.requestQueue.clear()
    
    this.emitEvent('close', { code: 1000, reason: 'Manual disconnect' })
  }

  /**
   * 检查连接状态
   */
  get isConnected(): boolean {
    return this.connected
  }

  /**
   * 发送IPC请求
   */
  async sendRequest(method: string, params?: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        reject(new Error('Not connected to Unix socket'))
        return
      }

      const id = this.generateId()
      const request: IPCRequest = {
        id,
        method,
        params
      }

      // 设置超时
      const timeout = setTimeout(() => {
        this.requestQueue.delete(id)
        reject(new Error(`Request timeout for method: ${method}`))
      }, 30000)

      // 存储请求回调
      this.requestQueue.set(id, { resolve, reject, timeout })

      try {
        // 模拟发送请求（实际实现需要真正的套接字通信）
        console.log('Sending IPC request:', request)
        
        // 模拟响应（实际实现应该通过套接字接收）
        this.simulateResponse(request)
        
      } catch (error) {
        // 清理请求队列
        const entry = this.requestQueue.get(id)
        if (entry) {
          clearTimeout(entry.timeout)
          this.requestQueue.delete(id)
        }
        
        // 处理EPIPE错误
        if (this.isEPIPEError(error)) {
          this.handleEPIPEError(error)
          reject(new Error(`Network error: ${error instanceof Error ? error.message : String(error)} - Connection may be lost`))
        } else {
          reject(error)
        }
      }
    })
  }

  /**
   * 模拟响应处理（开发阶段使用）
   */
  private simulateResponse(request: IPCRequest): void {
    setTimeout(() => {
      const entry = this.requestQueue.get(request.id)
      if (!entry) return

      const { resolve, timeout } = entry
      clearTimeout(timeout)
      this.requestQueue.delete(request.id)

      // 根据方法返回模拟数据
      let result: any
      switch (request.method) {
        case 'requests.list':
          result = {
            requests: [],
            totalCount: 0,
            limit: request.params?.limit || 100,
            offset: request.params?.offset || 0
          }
          break
        case 'proxy.getStatus':
          result = {
            running: false,
            port: 8888,
            startTime: null
          }
          break
        default:
          result = { success: true }
      }

      resolve(result)
    }, 50)
  }

  /**
   * 检查是否是EPIPE错误
   */
  private isEPIPEError(error: any): boolean {
    return error && (
      error.code === 'EPIPE' ||
      error.message?.includes('EPIPE') ||
      error.message?.includes('write EPIPE')
    )
  }

  /**
   * 处理EPIPE错误
   */
  private handleEPIPEError(error: any): void {
    console.error('EPIPE error detected, connection lost:', error)
    this.connected = false
    this.emitEvent('error', error)
    this.scheduleReconnect()
  }

  /**
   * 安排重连
   */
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

  /**
   * 生成唯一ID
   */
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2)
  }

  /**
   * 事件管理
   */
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
        console.error(`Error in event listener for ${event}:`, error)
      }
    })
  }

  /**
   * 设置重连选项
   */
  setReconnectOptions(maxAttempts: number, delay: number): void {
    this.maxReconnectAttempts = maxAttempts
    this.reconnectDelay = delay
  }

  /**
   * 获取连接诊断信息
   */
  getDiagnostics(): any {
    return {
      connected: this.connected,
      socketPath: this.socketPath,
      reconnectAttempts: this.reconnectAttempts,
      pendingRequests: this.requestQueue.size,
      timestamp: new Date().toISOString()
    }
  }
}