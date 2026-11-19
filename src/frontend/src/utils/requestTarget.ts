import { formatHeaderValue } from './httpHeaders'

export interface RequestTargetSource {
  url?: string
  path?: string
  host?: string
  targetPort?: number
  isTLS?: boolean
  headers?: Record<string, string | string[]>
}

const SCHEME_RE = /^[a-z][a-z\d+.-]*:\/\//i
const PROTOCOL_RELATIVE_RE = /^\/\//

function parseUrl(value: string): URL | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!SCHEME_RE.test(trimmed) && !PROTOCOL_RELATIVE_RE.test(trimmed)) return null
  try {
    return new URL(trimmed.startsWith('//') ? `http:${trimmed}` : trimmed)
  } catch {
    return null
  }
}

function stripHash(value: string): string {
  const hashIndex = value.indexOf('#')
  return hashIndex >= 0 ? value.slice(0, hashIndex) : value
}

function normalizePath(value: string): string {
  const target = stripHash(value.trim())
  if (!target) return '/'
  if (target === '*') return target
  return target.startsWith('/') ? target : `/${target}`
}

function pathFromUrl(parsed: URL): string {
  return `${parsed.pathname || '/'}${parsed.search}`
}

export function requestTarget(source: RequestTargetSource): string {
  const url = source.url?.trim() || ''
  const path = source.path?.trim() || ''
  const parsedUrl = parseUrl(url)

  if (parsedUrl) {
    const target = pathFromUrl(parsedUrl)
    const queryIndex = path.indexOf('?')
    if (!parsedUrl.search && queryIndex >= 0) {
      const query = stripHash(path.slice(queryIndex + 1))
      if (query) return `${parsedUrl.pathname || '/'}?${query}`
    }
    return target
  }

  const parsedPath = parseUrl(path)
  if (parsedPath) return pathFromUrl(parsedPath)

  if (path) return normalizePath(path)
  return url ? normalizePath(url) : '/'
}

function headerValue(headers: Record<string, string | string[]> | undefined, name: string): string {
  if (!headers) return ''
  const entry = Object.entries(headers).find(([key]) => key.trim().toLowerCase() === name)
  return entry ? formatHeaderValue(entry[1]) : ''
}

function hostWithPort(host: string, port: number | undefined, isTLS: boolean | undefined): string {
  if (!port) return host
  const defaultPort = isTLS ? 443 : 80
  if (port === defaultPort) return host
  const bracketedIpv6 = host.startsWith('[')
  if (!bracketedIpv6 && host.includes(':')) return host
  return `${host}:${port}`
}

function resolveHost(source: RequestTargetSource): string {
  const headerHost = headerValue(source.headers, 'host')
  if (headerHost) return headerHost
  const parsed = parseUrl(source.url || '')
  if (parsed?.host) return parsed.host
  const host = source.host?.trim() || ''
  return host ? hostWithPort(host, source.targetPort, source.isTLS) : ''
}

export function hostWithTarget(source: RequestTargetSource): string {
  const host = resolveHost(source)
  const target = requestTarget(source)
  return host ? `${host}${target}` : target
}

export function absoluteUrl(source: RequestTargetSource): string {
  const parsed = parseUrl(source.url || '')
  const scheme = parsed?.protocol.replace(':', '') || (source.isTLS ? 'https' : 'http')
  const host = resolveHost(source)
  const target = requestTarget(source)
  if (!host) return target
  return `${scheme}://${host}${target}`
}
