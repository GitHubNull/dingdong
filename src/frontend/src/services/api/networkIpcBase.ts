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
import { TrafficIpcApiBase } from './trafficIpcBase'

export abstract class NetworkIpcApiBase extends TrafficIpcApiBase {
  getNetworkConfig(): Promise<NetworkConfigDto> {
    return this.ipcCall('network.getConfig', () => this.networkCall('getNetworkConfig'))
  }

  saveNetworkConnections(connections: ConnectionsSection): Promise<NetworkSaveResult> {
    return this.ipcCall('network.saveConnections', () =>
      this.networkCall('saveNetworkConnections', connections)
    )
  }

  saveNetworkHttp(http: HttpSection): Promise<NetworkSaveResult> {
    return this.ipcCall('network.saveHttp', () => this.networkCall('saveNetworkHttp', http))
  }

  saveNetworkTls(tls: TlsSection): Promise<NetworkSaveResult> {
    return this.ipcCall('network.saveTls', () => this.networkCall('saveNetworkTls', tls))
  }

  saveNetworkDns(dns: DnsSection): Promise<NetworkSaveResult> {
    return this.ipcCall('network.saveDns', () => this.networkCall('saveNetworkDns', dns))
  }

  getSeenServerCertificates(): Promise<SeenCertSummary[]> {
    return this.ipcCall('network.seenCerts', () => this.networkCall('getSeenServerCertificates'))
  }

  getSeenServerCertificate(id: string): Promise<SeenCertDetail> {
    return this.ipcCall('network.seenCert', () => this.networkCall('getSeenServerCertificate', id))
  }

  respondNetworkCredentials(
    challengeId: string,
    reply: Record<string, string> | null
  ): Promise<void> {
    return this.ipcCall('network.respondCredentials', () =>
      this.networkCall('respondNetworkCredentials', challengeId, reply)
    )
  }

  onNetworkCredentialsRequired(callback: (data: any) => void): void {
    this.adapterOf().on('networkCredentialsRequired', callback)
  }

  onReplayStreamChunk(
    callback: (data: import('./replayStreamTauriApi').ReplayStreamChunkPayload) => void
  ): void {
    this.adapterOf().on('replayStreamChunk', callback)
  }

  onReplayStreamEnd(
    callback: (data: import('./replayStreamTauriApi').ReplayStreamEndPayload) => void
  ): void {
    this.adapterOf().on('replayStreamEnd', callback)
  }

  onNetworkConfigChanged(callback: (data: any) => void): void {
    this.adapterOf().on('networkConfigChanged', callback)
  }

  private networkCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(`适配器不支持网络设置操作 ${method}`)
    return fn.apply(adapter, args) as Promise<T>
  }
}
