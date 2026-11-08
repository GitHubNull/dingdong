import type { ProxyListenerConfig, ProxyListenerStatus, ProxyStatus } from '@/services/api'
import { i18n } from '@/i18n'

export const DEFAULT_LISTENER: ProxyListenerConfig = { host: '0.0.0.0', port: 8888 }
export const MAX_LISTENERS = 16

export interface ListenerDraft {
  host: string
  // type="number" 输入会把 v-model 值转成 number，草稿需同时容纳两种形态
  port: string | number
}

export function createListenerDrafts(listeners: ProxyListenerConfig[]): ListenerDraft[] {
  const source = listeners.length > 0 ? listeners : [DEFAULT_LISTENER]
  return source.map(listener => ({ host: listener.host, port: String(listener.port) }))
}

export function isIPv4(value: string): boolean {
  const parts = value.split('.')
  if (parts.length !== 4) return false
  return parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

export function isIPv6(value: string): boolean {
  if (!value.includes(':')) return false
  try {
    new URL(`http://[${value}]/`)
    return true
  } catch {
    return false
  }
}

/** 归一化 IP 字面量；非法输入返回 null。IPv6 去括号并压缩为规范形式。 */
export function normalizeHost(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  if (isIPv4(trimmed)) return trimmed

  const bare = trimmed.startsWith('[') && trimmed.endsWith(']')
    ? trimmed.slice(1, -1)
    : trimmed
  if (!isIPv6(bare)) return null
  try {
    return new URL(`http://[${bare}]/`).hostname.replace(/^\[|\]$/g, '')
  } catch {
    return null
  }
}

export function isWildcardHost(host: string): boolean {
  return host === '0.0.0.0' || host === '::'
}

export function formatHost(host: string): string {
  return host.includes(':') ? `[${host}]` : host
}

export function formatListener(listener: { host: string; port: number }): string {
  return `${formatHost(listener.host)}:${listener.port}`
}

export function formatListenerList(listeners: { host: string; port: number }[]): string {
  return listeners.map(formatListener).join('、')
}

export interface DraftValidation {
  listeners: ProxyListenerConfig[]
  error: string | null
}

export function validateListenerDrafts(drafts: ListenerDraft[]): DraftValidation {
  if (drafts.length === 0) {
    return { listeners: [], error: i18n.global.t('layout.listenerErr.needOne') }
  }
  if (drafts.length > MAX_LISTENERS) {
    return { listeners: [], error: i18n.global.t('layout.listenerErr.tooMany', { max: MAX_LISTENERS }) }
  }

  const listeners: ProxyListenerConfig[] = []
  for (const [index, draft] of drafts.entries()) {
    const host = normalizeHost(draft.host)
    if (!host) {
      return { listeners: [], error: i18n.global.t('layout.listenerErr.invalidHost', { n: index + 1 }) }
    }
    const rawPort = String(draft.port ?? '').trim()
    if (!/^\d{1,5}$/.test(rawPort)) {
      return { listeners: [], error: i18n.global.t('layout.listenerErr.invalidPort', { n: index + 1 }) }
    }
    const port = Number(rawPort)
    if (port < 1 || port > 65535) {
      return { listeners: [], error: i18n.global.t('layout.listenerErr.portRange', { n: index + 1 }) }
    }
    listeners.push({ host, port })
  }

  const seen = new Set<string>()
  for (const listener of listeners) {
    const key = `${listener.host}:${listener.port}`
    if (seen.has(key)) {
      return { listeners: [], error: i18n.global.t('layout.listenerErr.duplicate', { addr: formatListener(listener) }) }
    }
    seen.add(key)
  }
  for (const listener of listeners) {
    if (!isWildcardHost(listener.host)) continue
    const samePort = listeners.filter(item => item.port === listener.port)
    if (samePort.length > 1) {
      return {
        listeners: [],
        error: i18n.global.t('layout.listenerErr.wildcardConflict', { port: listener.port })
      }
    }
  }

  return { listeners, error: null }
}

export function sameListeners(
  a: { host: string; port: number }[],
  b: { host: string; port: number }[]
): boolean {
  if (a.length !== b.length) return false
  return a.every((listener, index) => (
    listener.host === b[index].host && listener.port === b[index].port
  ))
}

export function listenerStatuses(status: ProxyStatus | null): ProxyListenerStatus[] {
  return status?.listeners ?? []
}

export function isRunningStatus(status: ProxyStatus | null): boolean {
  return !!status?.running
}

interface ProxyStatusEvent {
  running?: boolean
  port?: number
  startTime?: string | null
  captureCount?: number
  listeners?: ProxyListenerStatus[]
}

/** 合并 proxy:statusChanged 事件，事件缺少的字段沿用旧状态。 */
export function mergeProxyStatusEvent(
  previous: ProxyStatus | null,
  event: ProxyStatusEvent
): ProxyStatus {
  const running = event.running ?? previous?.running ?? false
  const previousListeners = previous?.listeners ?? []
  const listeners = event.listeners ?? previousListeners.map(listener => ({
    ...listener,
    running
  }))
  return {
    running,
    port: event.port ?? (running ? previous?.port ?? 0 : 0),
    captureCount: event.captureCount ?? previous?.captureCount ?? 0,
    startTime: event.startTime ?? (running ? previous?.startTime ?? null : null),
    listeners
  }
}
