import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import type {
  ConnectionsSection,
  DnsSection,
  HttpSection,
  NetworkConfigDto,
  NetworkSaveResult,
  SeenCertDetail,
  SeenCertSummary,
  TlsSection
} from './networkTypes'

export interface NetworkCredentialsRequiredPayload {
  challengeId: string
  host: string
  authType: string
  realm: string
  scheme: number
  authScope: 'origin' | 'proxy'
  timeoutMs: number
}

export interface NetworkCredentialReply {
  username: string
  password: string
  domain: string
  domainHostname: string
}

export interface NetworkConfigChangedPayload {
  section: 'connections' | 'http' | 'tls' | 'dns'
  restarted: boolean
}

type NetworkEventCallback = (data: any) => void

/**
 * 网络设置特性 API（独立文件，避免 tauriApi.ts 超出行数上限）。
 * 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class NetworkTauriApiService {
  private eventListeners: Map<string, NetworkEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const unlistenCredentials = await listen('network:credentialsRequired', (event) =>
          this.emitEvent('networkCredentialsRequired', event.payload)
        )
        const unlistenConfig = await listen('network:configChanged', (event) =>
          this.emitEvent('networkConfigChanged', event.payload)
        )
        this.unlisteners.push(unlistenCredentials, unlistenConfig)
      } catch (error) {
        console.warn('Failed to listen for network events:', error)
      }
    })()
    return this.initializePromise
  }

  async getNetworkConfig(): Promise<NetworkConfigDto> {
    return invoke('get_network_config')
  }

  async saveNetworkConnections(connections: ConnectionsSection): Promise<NetworkSaveResult> {
    return invoke('save_network_connections', { connections })
  }

  async saveNetworkHttp(http: HttpSection): Promise<NetworkSaveResult> {
    return invoke('save_network_http', { http })
  }

  async saveNetworkTls(tls: TlsSection): Promise<NetworkSaveResult> {
    return invoke('save_network_tls', { tls })
  }

  async saveNetworkDns(dns: DnsSection): Promise<NetworkSaveResult> {
    return invoke('save_network_dns', { dns })
  }

  async getSeenServerCertificates(): Promise<SeenCertSummary[]> {
    return invoke('get_seen_server_certificates')
  }

  async getSeenServerCertificate(id: string): Promise<SeenCertDetail> {
    return invoke('get_seen_server_certificate', { id })
  }

  async respondNetworkCredentials(
    challengeId: string,
    reply: NetworkCredentialReply | null
  ): Promise<void> {
    await invoke('respond_network_credentials', { challengeId, reply })
  }

  onCredentialsRequired(callback: NetworkEventCallback): void {
    this.addEventListener('networkCredentialsRequired', callback)
  }

  onConfigChanged(callback: NetworkEventCallback): void {
    this.addEventListener('networkConfigChanged', callback)
  }

  private addEventListener(event: string, callback: NetworkEventCallback): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)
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
}

export const networkTauriApi = new NetworkTauriApiService()
