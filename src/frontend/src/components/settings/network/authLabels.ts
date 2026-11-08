/**
 * 网络设置各枚举的标签与下拉选项（i18n 工厂模式：组件内用 useI18n 的 t 调用，
 * 模块级常量改为 (t) => [...] 以便语言切换后响应）。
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

export type Translate = (key: string) => string

export interface EnumOption<T extends string> {
  value: T
  label: string
}

export const AUTH_TYPE_VALUES: NetworkAuthType[] = ['basic', 'digest', 'ntlmV1', 'ntlmV2']
export const PROXY_AUTH_TYPE_VALUES: NetworkProxyAuthType[] = ['none', 'basic', 'ntlmV1', 'ntlmV2']
export const SPNEGO_ENCODING_VALUES: SpnegoEncoding[] = ['der', 'rawToken']
export const NEGOTIATE_SCHEME_VALUES: NegotiateAuthScheme[] = ['negotiate', 'ntlm']
export const TLS_NEGOTIATION_VALUES: TlsNegotiationMode[] = ['allSupported', 'defaults', 'custom']
export const CLIENT_CERT_TYPE_VALUES: ClientCertType[] = ['pkcs12', 'pem']
export const IP_VERSION_VALUES: IpVersionPreference[] = ['system', 'preferIpv4', 'preferIpv6']

function labelOf(t: Translate, key: string): string {
  return t(`settings.network.labels.${key}`)
}

export function authTypeLabel(value: NetworkAuthType, t: Translate): string {
  const keys: Record<NetworkAuthType, string> = {
    basic: 'authBasic',
    digest: 'authDigest',
    ntlmV1: 'authNtlmV1',
    ntlmV2: 'authNtlmV2'
  }
  return labelOf(t, keys[value])
}

export function authTypeOptions(t: Translate): EnumOption<NetworkAuthType>[] {
  return AUTH_TYPE_VALUES.map((value) => ({ value, label: authTypeLabel(value, t) }))
}

export function proxyAuthTypeLabel(value: NetworkProxyAuthType, t: Translate): string {
  const keys: Record<NetworkProxyAuthType, string> = {
    none: 'proxyAuthNone',
    basic: 'authBasic',
    ntlmV1: 'authNtlmV1',
    ntlmV2: 'authNtlmV2'
  }
  return labelOf(t, keys[value])
}

export function proxyAuthTypeOptions(t: Translate): EnumOption<NetworkProxyAuthType>[] {
  return PROXY_AUTH_TYPE_VALUES.map((value) => ({ value, label: proxyAuthTypeLabel(value, t) }))
}

export function spnegoEncodingOptions(t: Translate): EnumOption<SpnegoEncoding>[] {
  return [
    { value: 'der', label: labelOf(t, 'spnegoDer') },
    { value: 'rawToken', label: labelOf(t, 'spnegoRaw') }
  ]
}

export function negotiateSchemeOptions(t: Translate): EnumOption<NegotiateAuthScheme>[] {
  return [
    { value: 'negotiate', label: labelOf(t, 'negotiateAuto') },
    { value: 'ntlm', label: labelOf(t, 'negotiateNtlm') }
  ]
}

export function tlsNegotiationOptions(t: Translate): EnumOption<TlsNegotiationMode>[] {
  return [
    { value: 'allSupported', label: labelOf(t, 'tlsAllSupported') },
    { value: 'defaults', label: labelOf(t, 'tlsDefaults') },
    { value: 'custom', label: labelOf(t, 'tlsCustom') }
  ]
}

export function clientCertTypeLabel(value: ClientCertType, t: Translate): string {
  return labelOf(t, value === 'pkcs12' ? 'certPkcs12' : 'certPem')
}

export function clientCertTypeOptions(t: Translate): EnumOption<ClientCertType>[] {
  return CLIENT_CERT_TYPE_VALUES.map((value) => ({ value, label: clientCertTypeLabel(value, t) }))
}

export function ipVersionOptions(t: Translate): EnumOption<IpVersionPreference>[] {
  return [
    { value: 'system', label: labelOf(t, 'ipSystem') },
    { value: 'preferIpv4', label: labelOf(t, 'ipPreferIpv4') },
    { value: 'preferIpv6', label: labelOf(t, 'ipPreferIpv6') }
  ]
}
