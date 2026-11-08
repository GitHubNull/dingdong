import { i18n } from '@/i18n'
interface BootstrapConfig {
  token: string
  port: number
}

interface DebugEvent {
  event: string
  payload: unknown
}

type EventHandler = (event: string, payload: unknown) => void
type ReconnectHandler = () => void

export class WebDebugTransport {
  private config: BootstrapConfig | null = null
  private socket: WebSocket | null = null
  private connectPromise: Promise<void> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0
  private stopped = true
  private connected = false
  private needsResync = false

  constructor(
    private readonly onEvent: EventHandler,
    private readonly onReconnect: ReconnectHandler
  ) {}

  async connect(): Promise<void> {
    if (this.connected) return
    if (this.connectPromise) return this.connectPromise
    this.stopped = false
    this.connectPromise = this.establish()
    try {
      await this.connectPromise
    } catch (error) {
      this.scheduleReconnect()
      throw error
    } finally {
      this.connectPromise = null
    }
  }

  disconnect(): void {
    this.stopped = true
    this.connected = false
    this.needsResync = true
    this.config = null
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  isConnected(): boolean {
    return this.connected
  }

  async invoke<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    if (!this.config) this.config = await this.fetchConfig()
    let response = await this.post(this.config, name, args)
    if (response.status === 401) {
      this.config = await this.fetchConfig()
      response = await this.post(this.config, name, args)
    }
    if (!response.ok) {
      throw new Error(await this.responseError(response))
    }
    const text = await response.text()
    return (text ? JSON.parse(text) : null) as T
  }

  private async establish(): Promise<void> {
    this.config = await this.fetchConfig()
    await this.openSocket(this.config)
    this.connected = true
    this.reconnectAttempt = 0
    if (this.needsResync) {
      this.needsResync = false
      try {
        this.onReconnect()
      } catch (error) {
        console.error('Web debug reconnect handler failed:', error)
      }
    }
  }

  private async fetchConfig(): Promise<BootstrapConfig> {
    let response: Response
    try {
      response = await fetch('/__dingdong_debug__/config', { cache: 'no-store' })
    } catch {
      throw new Error(i18n.global.t('common.api.viteEntryFail'))
    }
    if (!response.ok) {
      throw new Error(i18n.global.t('common.api.webDebugUnavailable', { msg: await this.responseError(response) }))
    }
    const config = await response.json() as Partial<BootstrapConfig>
    if (
      typeof config.token !== 'string'
      || !Number.isInteger(config.port)
      || (config.port as number) <= 0
      || (config.port as number) > 65535
    ) {
      throw new Error(i18n.global.t('common.api.webDebugBadConfig'))
    }
    return config as BootstrapConfig
  }

  private post(
    config: BootstrapConfig,
    name: string,
    args: Record<string, unknown>
  ): Promise<Response> {
    return fetch(`http://127.0.0.1:${config.port}/invoke`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name, args })
    })
  }

  private openSocket(config: BootstrapConfig): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`ws://127.0.0.1:${config.port}/events`)
      this.socket = socket
      let ready = false
      let settled = false
      const authTimeout = setTimeout(() => {
        if (settled) return
        settled = true
        socket.close()
        reject(new Error(i18n.global.t('common.api.wsAuthTimeout')))
      }, 5000)

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'auth', token: config.token }))
      }
      socket.onmessage = (message) => {
        if (typeof message.data !== 'string') return
        let event: DebugEvent
        try {
          event = JSON.parse(message.data) as DebugEvent
        } catch {
          return
        }
        if (event.event === 'debug:ready') {
          if (!settled) {
            settled = true
            ready = true
            clearTimeout(authTimeout)
            resolve()
          }
          return
        }
        if (ready) this.onEvent(event.event, event.payload)
      }
      socket.onerror = () => {
        if (settled) return
        settled = true
        clearTimeout(authTimeout)
        reject(new Error(i18n.global.t('common.api.wsConnectFail')))
      }
      socket.onclose = () => {
        clearTimeout(authTimeout)
        const isCurrent = this.socket === socket
        if (isCurrent) this.socket = null
        if (!settled) {
          settled = true
          reject(new Error(i18n.global.t('common.api.wsAuthFail')))
        }
        if (ready && isCurrent) {
          this.connected = false
          this.needsResync = true
          this.scheduleReconnect()
        }
      }
    })
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer || this.connected) return
    const delay = Math.min(500 * 2 ** this.reconnectAttempt, 5000)
    this.reconnectAttempt += 1
    const jitter = Math.floor(Math.random() * 200)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.connect().catch(() => undefined)
    }, delay + jitter)
  }

  private async responseError(response: Response): Promise<string> {
    const text = await response.text()
    if (!text) return `HTTP ${response.status}`
    try {
      const body = JSON.parse(text) as { error?: unknown }
      return typeof body.error === 'string' ? body.error : `HTTP ${response.status}`
    } catch {
      return text
    }
  }
}
