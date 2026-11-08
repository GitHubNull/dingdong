/**
 * 网络设置（参照 Burp Suite Settings→Network 四页）的前端类型与默认值。
 * 与后端 network/settings.rs 的 serde camelCase 输出一一对应。
 */

export type NetworkAuthType = 'basic' | 'digest' | 'ntlmV1' | 'ntlmV2'
export type NetworkProxyAuthType = 'none' | 'basic' | 'ntlmV1' | 'ntlmV2'
export type SpnegoEncoding = 'der' | 'rawToken'
export type NegotiateAuthScheme = 'negotiate' | 'ntlm'
export type IpVersionPreference = 'system' | 'preferIpv4' | 'preferIpv6'
export type TlsNegotiationMode = 'allSupported' | 'defaults' | 'custom'
export type ClientCertType = 'pkcs12' | 'pem'

export interface PlatformAuthRule {
  enabled: boolean
  destinationHost: string
  authType: NetworkAuthType
  username: string
  password: string
  domain: string
  domainHostname: string
}

export interface PlatformAuthSettings {
  enabled: boolean
  rules: PlatformAuthRule[]
  promptOnFailure: boolean
}

export interface TimeoutSettings {
  connect: number
  normal: number
  openEnded: number
  dnsResolution: number
  failedDns: number
}

export interface UpstreamProxyRule {
  enabled: boolean
  destinationHost: string
  proxyHost: string
  proxyPort: number
  authType: NetworkProxyAuthType
  username: string
  password: string
  domain: string
  domainHostname: string
  spnegoEncoding: SpnegoEncoding
  negotiateAuthScheme: NegotiateAuthScheme
  description: string
}

export interface SocksProxySettings {
  enabled: boolean
  host: string
  port: number
  username: string
  password: string
  dnsOverSocks: boolean
  bypassHosts: string[]
}

export interface ConnectionsSection {
  platformAuth: PlatformAuthSettings
  timeouts: TimeoutSettings
  upstreamProxies: UpstreamProxyRule[]
  socks: SocksProxySettings
}

export interface RedirectTypes {
  status3xxLocation: boolean
  refreshHeader: boolean
  metaRefresh: boolean
  javascriptDriven: boolean
  anyStatusLocation: boolean
}

export interface StreamingRule {
  enabled: boolean
  prefix: string
  includeSubdomains: boolean
}

export interface StreamingSettings {
  useAdvancedScopeControl: boolean
  rules: StreamingRule[]
  storeResponses: boolean
  stripChunkedMetadata: boolean
}

export interface Status100Settings {
  understand: boolean
  removeExpectHeader: boolean
}

export interface Http1Settings {
  useKeepAlive: boolean
}

export interface Http2Settings {
  prefer: boolean
}

export interface HttpSection {
  redirects: RedirectTypes
  streaming: StreamingSettings
  status100: Status100Settings
  http1: Http1Settings
  http2: Http2Settings
}

export interface TlsCustomSettings {
  enableTls12: boolean
  enableTls13: boolean
  cipherSuites: string[]
}

export interface ClientCertRule {
  enabled: boolean
  destinationHost: string
  certType: ClientCertType
  certPath: string
  password: string
}

export interface TlsSection {
  verifyUpstreamTls: boolean
  negotiation: TlsNegotiationMode
  custom: TlsCustomSettings
  allowUnsafeRenegotiation: boolean
  disableSessionResume: boolean
  disableSni: boolean
  clientCertificates: ClientCertRule[]
}

export interface DnsOverrideRule {
  enabled: boolean
  hostname: string
  ipAddress: string
}

export interface DnsSection {
  preferredIpVersion: IpVersionPreference
  overrides: DnsOverrideRule[]
}

export interface NetworkSettings {
  version: number
  connections: ConnectionsSection
  http: HttpSection
  tls: TlsSection
  dns: DnsSection
}

export interface NetworkConfigDto {
  config: NetworkSettings
  clientCertStatuses: ClientCertStatus[]
}

export interface ClientCertStatus {
  alias: string | null
  subject: string | null
  issuer: string | null
  keyAlgorithm: string | null
  intermediateCas: number
  error: string | null
}

export interface SeenCertSummary {
  id: string
  host: string
  name: string
  issuer: string
  firstSeen: string
}

export interface SeenCertDetail {
  summary: SeenCertSummary
  chainPems: string[]
  serial: string
  sans: string[]
  validFrom: string
  validTo: string
  keyAlgorithm: string
}

export interface NetworkSaveResult {
  config: NetworkSettings
  restarted: boolean
}

export type NetworkSectionName = 'connections' | 'http' | 'tls' | 'dns'

/** ring provider 支持的 TLS 套件（与后端 network/tls_suites.rs 一致）。 */
export const TLS13_SUITE_NAMES = [
  'TLS_AES_128_GCM_SHA256',
  'TLS_AES_256_GCM_SHA384',
  'TLS_CHACHA20_POLY1305_SHA256'
]

export const TLS12_SUITE_NAMES = [
  'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256',
  'TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384',
  'TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256',
  'TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256',
  'TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384',
  'TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256'
]

export const TLS_ALL_SUITE_NAMES = [...TLS13_SUITE_NAMES, ...TLS12_SUITE_NAMES]

/** 默认值与后端 Default 实现保持一致（对齐 Burp 截图默认）。 */
export const DEFAULT_NETWORK_SETTINGS: NetworkSettings = {
  version: 1,
  connections: {
    platformAuth: { enabled: true, rules: [], promptOnFailure: false },
    timeouts: { connect: 120, normal: 120, openEnded: 10, dnsResolution: 300, failedDns: 60 },
    upstreamProxies: [],
    socks: {
      enabled: false,
      host: '',
      port: 0,
      username: '',
      password: '',
      dnsOverSocks: false,
      bypassHosts: []
    }
  },
  http: {
    redirects: {
      status3xxLocation: true,
      refreshHeader: true,
      metaRefresh: true,
      javascriptDriven: false,
      anyStatusLocation: false
    },
    streaming: {
      useAdvancedScopeControl: false,
      rules: [],
      storeResponses: true,
      stripChunkedMetadata: true
    },
    status100: { understand: true, removeExpectHeader: false },
    http1: { useKeepAlive: false },
    http2: { prefer: true }
  },
  tls: {
    verifyUpstreamTls: false,
    negotiation: 'allSupported',
    custom: { enableTls12: true, enableTls13: true, cipherSuites: [] },
    allowUnsafeRenegotiation: false,
    disableSessionResume: false,
    disableSni: false,
    clientCertificates: []
  },
  dns: { preferredIpVersion: 'system', overrides: [] }
}
