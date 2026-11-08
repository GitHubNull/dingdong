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
import { TrafficWebDebugBase } from './trafficWebDebugBase'

const WRITE_OPS = '调试桥仅支持网络设置只读查看，配置修改请使用桌面窗口'

/**
 * 调试桥只转发 get_network_config（白名单只读）；
 * 分节保存与凭据应答为写操作，按项目政策排除。
 */
export abstract class NetworkWebDebugBase extends TrafficWebDebugBase {
  async getNetworkConfig(): Promise<NetworkConfigDto> {
    return this.wsTransport().invoke('get_network_config')
  }

  saveNetworkConnections(_connections: ConnectionsSection): Promise<NetworkSaveResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveNetworkHttp(_http: HttpSection): Promise<NetworkSaveResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveNetworkTls(_tls: TlsSection): Promise<NetworkSaveResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveNetworkDns(_dns: DnsSection): Promise<NetworkSaveResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  async getSeenServerCertificates(): Promise<SeenCertSummary[]> {
    return this.wsTransport().invoke('get_seen_server_certificates')
  }

  async getSeenServerCertificate(id: string): Promise<SeenCertDetail> {
    return this.wsTransport().invoke('get_seen_server_certificate', { id })
  }

  respondNetworkCredentials(
    _challengeId: string,
    _reply: Record<string, string> | null
  ): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
