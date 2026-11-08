import { networkTauriApi } from './networkTauriApi'
import type {
  ConnectionsSection,
  DnsSection,
  HttpSection,
  NetworkConfigDto,
  NetworkSaveResult,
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
}
