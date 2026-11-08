/**
 * 网络设置各枚举的中文标签与下拉选项（与 networkTypes 的值一一对应）。
 */

import type {
  ClientCertType,
  IpVersionPreference,
  NetworkAuthType,
  NetworkProxyAuthType,
  NegotiateAuthScheme,
  SpnegoEncoding,
  TlsNegotiationMode
} from '@/services/api/networkTypes'

export interface EnumOption<T extends string> {
  value: T
  label: string
}

export const AUTH_TYPE_OPTIONS: EnumOption<NetworkAuthType>[] = [
  { value: 'basic', label: 'Basic' },
  { value: 'digest', label: 'Digest' },
  { value: 'ntlmV1', label: 'NTLMv1' },
  { value: 'ntlmV2', label: 'NTLMv2' }
]

export function authTypeLabel(value: NetworkAuthType): string {
  return AUTH_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export const PROXY_AUTH_TYPE_OPTIONS: EnumOption<NetworkProxyAuthType>[] = [
  { value: 'none', label: '无认证' },
  { value: 'basic', label: 'Basic' },
  { value: 'ntlmV1', label: 'NTLMv1' },
  { value: 'ntlmV2', label: 'NTLMv2' }
]

export function proxyAuthTypeLabel(value: NetworkProxyAuthType): string {
  return PROXY_AUTH_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export const SPNEGO_ENCODING_OPTIONS: EnumOption<SpnegoEncoding>[] = [
  { value: 'der', label: 'SPNEGO（DER 包装）' },
  { value: 'rawToken', label: '原始 NTLM 令牌' }
]

export const NEGOTIATE_SCHEME_OPTIONS: EnumOption<NegotiateAuthScheme>[] = [
  { value: 'negotiate', label: 'Negotiate（自动回落）' },
  { value: 'ntlm', label: '仅 NTLM' }
]

export const TLS_NEGOTIATION_OPTIONS: EnumOption<TlsNegotiationMode>[] = [
  { value: 'allSupported', label: '使用全部支持的协议与加密套件' },
  { value: 'defaults', label: '使用默认协议与加密套件' },
  { value: 'custom', label: '使用自定义协议与加密套件' }
]

export const CLIENT_CERT_TYPE_OPTIONS: EnumOption<ClientCertType>[] = [
  { value: 'pkcs12', label: '文件（PKCS#12）' },
  { value: 'pem', label: '文件（PEM）' }
]

export function clientCertTypeLabel(value: ClientCertType): string {
  return CLIENT_CERT_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export const IP_VERSION_OPTIONS: EnumOption<IpVersionPreference>[] = [
  { value: 'system', label: '使用系统默认行为' },
  { value: 'preferIpv4', label: '优先 IPv4' },
  { value: 'preferIpv6', label: '优先 IPv6' }
]
