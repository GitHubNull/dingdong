/**
 * 网络设置的前端即时校验与规则列表工具。
 * 后端 validate.rs 是权威校验；这里做同语义的快速反馈。
 */

import type {
  ClientCertRule,
  ConnectionsSection,
  DnsOverrideRule,
  DnsSection,
  HttpSection,
  SocksProxySettings,
  TlsSection,
  UpstreamProxyRule
} from '@/services/api/networkTypes'
import { TLS12_SUITE_NAMES, TLS13_SUITE_NAMES } from '@/services/api/networkTypes'

/** 就地移动列表项；delta=-1 上移 / +1 下移，越界时不动。 */
export function moveItem<T>(list: T[], index: number, delta: number): void {
  const target = index + delta
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(target, 0, item)
}

export function validateHostPattern(pattern: string): string | null {
  const value = pattern.trim()
  if (!value) return '目标主机不能为空'
  if (value.length > 253) return '目标主机过长（最多 253 字符）'
  if (/[\s/\\]/.test(value)) return '目标主机包含非法字符'
  const [host, portText] = splitPort(value)
  if (!host) return '目标主机缺少主机名'
  if (portText !== undefined && !/^\d{1,5}$/.test(portText)) return '目标主机端口无效'
  if (portText !== undefined && Number(portText) > 65535) return '目标主机端口无效'
  if (host !== '*' && host.split('.').some((segment) => segment === '')) {
    return '目标主机包含空标签'
  }
  return null
}

function splitPort(value: string): [string, string | undefined] {
  const index = value.lastIndexOf(':')
  if (index === -1) return [value, undefined]
  return [value.slice(0, index), value.slice(index + 1)]
}

export function validateUpstreamRule(rule: UpstreamProxyRule): string | null {
  const patternError = validateHostPattern(rule.destinationHost)
  if (patternError) return patternError
  if (!rule.proxyHost.trim()) {
    if (rule.proxyPort !== 0) return '代理主机为空时端口必须为空'
    return null
  }
  if (!(rule.proxyPort >= 1 && rule.proxyPort <= 65535)) return '已填代理主机时端口必须为 1-65535'
  if (rule.authType !== 'none' && !rule.username.trim()) return '启用认证时用户名不能为空'
  return null
}

export function validateConnections(connections: ConnectionsSection): string | null {
  const timeouts = [
    connections.timeouts.connect,
    connections.timeouts.normal,
    connections.timeouts.openEnded,
    connections.timeouts.dnsResolution,
    connections.timeouts.failedDns
  ]
  if (timeouts.some((value) => value < 0 || value > 86400)) {
    return '超时项必须在 0-86400 秒之间（0 表示永不超时）'
  }
  for (const rule of connections.platformAuth.rules) {
    const error = validateHostPattern(rule.destinationHost)
    if (error) return `平台认证规则：${error}`
    if (rule.destinationHost.trim() === '*') return '平台认证规则：目标主机不能为 *'
    if (!rule.username.trim()) return '平台认证规则：用户名不能为空'
  }
  for (const rule of connections.upstreamProxies) {
    const error = validateUpstreamRule(rule)
    if (error) return `上游代理规则：${error}`
  }
  if (connections.socks.enabled) {
    const error = validateSocks(connections.socks)
    if (error) return error
  }
  return null
}

export function validateSocks(socks: SocksProxySettings): string | null {
  if (!socks.enabled) return null
  if (!socks.host.trim()) return '启用 SOCKS 代理时必须填写 SOCKS 主机'
  if (!(socks.port >= 1 && socks.port <= 65535)) return '启用 SOCKS 代理时端口必须为 1-65535'
  for (const entry of socks.bypassHosts) {
    const error = validateHostPattern(entry)
    if (error) return `SOCKS 绕过主机 "${entry}"：${error}`
  }
  return null
}

export function validateUrlPrefix(prefix: string): string | null {
  const value = prefix.trim()
  if (!value) return 'URL 前缀不能为空'
  if (value.length > 2048) return 'URL 前缀过长'
  if (!value.startsWith('http://') && !value.startsWith('https://')) {
    return 'URL 前缀必须以 http:// 或 https:// 开头'
  }
  if (/\s/.test(value)) return 'URL 前缀不能包含空白字符'
  return null
}

export function validateHttp(http: HttpSection): string | null {
  for (const rule of http.streaming.rules) {
    const error = validateUrlPrefix(rule.prefix)
    if (error) return `流式响应规则：${error}`
  }
  return null
}

export function validateClientCertRule(rule: ClientCertRule): string | null {
  const error = validateHostPattern(rule.destinationHost)
  if (error) return error
  if (!rule.certPath.trim()) return '证书文件路径不能为空'
  return null
}

export function validateTls(tls: TlsSection): string | null {
  if (!tls.custom.enableTls12 && !tls.custom.enableTls13) {
    return '自定义 TLS 协议版本至少启用 TLS 1.2 或 TLS 1.3 之一'
  }
  for (const name of tls.custom.cipherSuites) {
    if (![...TLS13_SUITE_NAMES, ...TLS12_SUITE_NAMES].includes(name)) {
      return `不支持的加密套件: ${name}`
    }
    if (!tls.custom.enableTls13 && TLS13_SUITE_NAMES.includes(name)) {
      return `套件 ${name} 属于 TLS 1.3，但 TLS 1.3 未启用`
    }
    if (!tls.custom.enableTls12 && TLS12_SUITE_NAMES.includes(name)) {
      return `套件 ${name} 属于 TLS 1.2，但 TLS 1.2 未启用`
    }
  }
  for (const rule of tls.clientCertificates) {
    const error = validateClientCertRule(rule)
    if (error) return `客户端证书规则：${error}`
  }
  return null
}

export function validateDnsOverride(rule: DnsOverrideRule): string | null {
  const hostname = rule.hostname.trim()
  if (!hostname) return '主机名不能为空'
  if (hostname.length > 253) return '主机名过长'
  if (/[\s*?]/.test(hostname)) return '主机名不支持通配符'
  if (!isValidIp(rule.ipAddress.trim())) return `无效的 IP 地址 "${rule.ipAddress}"`
  return null
}

export function validateDns(dns: DnsSection): string | null {
  const seen = new Set<string>()
  for (const rule of dns.overrides) {
    const error = validateDnsOverride(rule)
    if (error) return `域名解析覆盖：${error}`
    const key = `${rule.hostname.toLowerCase()}->${rule.ipAddress}`
    if (seen.has(key)) return `域名解析覆盖重复: ${rule.hostname}`
    seen.add(key)
  }
  return null
}

function isValidIp(value: string): boolean {
  const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
  const ipv6 = /^[0-9a-fA-F:]+$/
  if (ipv4.test(value)) return true
  return value.includes(':') && ipv6.test(value) && value.length >= 2
}
