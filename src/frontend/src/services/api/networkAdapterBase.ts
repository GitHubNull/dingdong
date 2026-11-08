import { networkTauriApi } from './networkTauriApi'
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
import { TrafficAdapterBase } from './trafficAdapterBase'

export class NetworkAdapterBase extends TrafficAdapterBase {
  getNetworkConfig(): Promise<NetworkConfigDto> {
    return networkTauriApi.getNetworkConfig()
  }

  saveNetworkConnections(connections: ConnectionsSection): Promise<NetworkSaveResult> {
    return networkTauriApi.saveNetworkConnections(connections)
  }

  saveNetworkHttp(http: HttpSection): Promise<NetworkSaveResult> {
    return networkTauriApi.saveNetworkHttp(http)
  }

  saveNetworkTls(tls: TlsSection): Promise<NetworkSaveResult> {
    return networkTauriApi.saveNetworkTls(tls)
  }

  saveNetworkDns(dns: DnsSection): Promise<NetworkSaveResult> {
    return networkTauriApi.saveNetworkDns(dns)
  }

  getSeenServerCertificates(): Promise<SeenCertSummary[]> {
    return networkTauriApi.getSeenServerCertificates()
  }

  getSeenServerCertificate(id: string): Promise<SeenCertDetail> {
    return networkTauriApi.getSeenServerCertificate(id)
  }

  respondNetworkCredentials(
    challengeId: string,
    reply: Record<string, string> | null
  ): Promise<void> {
    return networkTauriApi.respondNetworkCredentials(
      challengeId,
      reply as Parameters<typeof networkTauriApi.respondNetworkCredentials>[1]
    )
  }
}
