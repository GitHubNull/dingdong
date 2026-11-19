export type HeaderValue = string | string[]
export type HeaderMap = Record<string, HeaderValue>

export function formatHeaderValue(value: HeaderValue): string {
  return Array.isArray(value) ? value.join(', ') : String(value)
}

const CANONICAL_NAMES: Record<string, string> = {
  host: 'Host',
  'user-agent': 'User-Agent',
  accept: 'Accept',
  'accept-language': 'Accept-Language',
  'accept-encoding': 'Accept-Encoding',
  'accept-charset': 'Accept-Charset',
  'content-type': 'Content-Type',
  'content-length': 'Content-Length',
  'content-encoding': 'Content-Encoding',
  'content-language': 'Content-Language',
  'content-disposition': 'Content-Disposition',
  connection: 'Connection',
  'cache-control': 'Cache-Control',
  cookie: 'Cookie',
  'set-cookie': 'Set-Cookie',
  referer: 'Referer',
  origin: 'Origin',
  authorization: 'Authorization',
  'proxy-authorization': 'Proxy-Authorization',
  'proxy-connection': 'Proxy-Connection',
  'upgrade-insecure-requests': 'Upgrade-Insecure-Requests',
  'if-none-match': 'If-None-Match',
  'if-modified-since': 'If-Modified-Since',
  'last-modified': 'Last-Modified',
  'x-forwarded-for': 'X-Forwarded-For',
  'x-real-ip': 'X-Real-IP',
  'x-request-id': 'X-Request-ID',
  'x-api-key': 'X-API-Key',
  'content-md5': 'Content-MD5',
  etag: 'ETag',
  'if-match': 'If-Match',
  'if-unmodified-since': 'If-Unmodified-Since',
  'if-range': 'If-Range',
  'accept-ranges': 'Accept-Ranges',
  'content-range': 'Content-Range',
  'www-authenticate': 'WWW-Authenticate',
  'proxy-authenticate': 'Proxy-Authenticate',
  'sec-websocket-key': 'Sec-WebSocket-Key',
  'sec-websocket-version': 'Sec-WebSocket-Version',
  'sec-websocket-extensions': 'Sec-WebSocket-Extensions',
  'sec-websocket-protocol': 'Sec-WebSocket-Protocol',
  'sec-websocket-accept': 'Sec-WebSocket-Accept',
  dnt: 'DNT',
  te: 'TE',
  traceparent: 'traceparent',
  tracestate: 'tracestate'
}

const SPECIAL_TOKENS: Record<string, string> = {
  id: 'ID',
  ip: 'IP',
  url: 'URL',
  uri: 'URI',
  api: 'API',
  md5: 'MD5',
  sha: 'SHA',
  sha256: 'SHA256',
  jwt: 'JWT',
  uuid: 'UUID',
  websocket: 'WebSocket',
  ch: 'CH',
  ua: 'UA',
  tls: 'TLS',
  ssl: 'SSL',
  http: 'HTTP',
  https: 'HTTPS'
}

export function canonicalHeaderName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return ''
  const lower = trimmed.toLowerCase()
  return CANONICAL_NAMES[lower] || lower.split('-').map(part =>
    SPECIAL_TOKENS[part] || (part ? part[0].toUpperCase() + part.slice(1) : part)
  ).join('-')
}

const PREFERRED_ORDER = [
  'host',
  'user-agent',
  'accept',
  'accept-language',
  'accept-encoding',
  'connection',
  'content-type',
  'content-length',
  'content-encoding',
  'referer',
  'origin',
  'cookie',
  'authorization'
]

const RANKS = new Map(PREFERRED_ORDER.map((name, index) => [name, index]))
const REMAINDER_RANK = PREFERRED_ORDER.length

export function orderedHeaderEntries(headers: HeaderMap | undefined): Array<[string, HeaderValue]> {
  if (!headers) return []
  return Object.entries(headers)
    .filter(([key]) => key.trim().length > 0)
    .map(([key, value], index) => {
      const lower = key.trim().toLowerCase()
      return { canonical: canonicalHeaderName(key), lower, value, index }
    })
    .sort((a, b) => {
      const rankA = RANKS.get(a.lower) ?? REMAINDER_RANK
      const rankB = RANKS.get(b.lower) ?? REMAINDER_RANK
      if (rankA !== rankB) return rankA - rankB
      if (rankA === REMAINDER_RANK) {
        const nameOrder = a.canonical.toLowerCase().localeCompare(b.canonical.toLowerCase())
        if (nameOrder !== 0) return nameOrder
      }
      return a.index - b.index
    })
    .map(({ canonical, value }) => [canonical, value])
}

export function formatHeaderLines(headers: HeaderMap | undefined): string[] {
  return orderedHeaderEntries(headers).map(([name, value]) => `${name}: ${formatHeaderValue(value)}`)
}

export interface RequestHeaderSource {
  headers?: HeaderMap
  host?: string
  targetPort?: number
  isTLS?: boolean
}

function hasHeader(headers: HeaderMap | undefined, name: string): boolean {
  return Boolean(headers && Object.keys(headers).some(key => key.trim().toLowerCase() === name))
}

function fallbackHost(message: RequestHeaderSource): string {
  const host = message.host?.trim() || ''
  if (!host) return ''
  if (host.startsWith('[')) {
    const port = message.targetPort
    return port ? `${host}:${port}` : host
  }
  if (host.includes(':')) return host
  const defaultPort = message.isTLS ? 443 : 80
  return message.targetPort && message.targetPort !== defaultPort
    ? `${host}:${message.targetPort}`
    : host
}

export function requestHeaderLines(message: RequestHeaderSource): string[] {
  const lines = formatHeaderLines(message.headers)
  if (!hasHeader(message.headers, 'host')) {
    const host = fallbackHost(message)
    if (host) lines.unshift(`Host: ${host}`)
  }
  return lines
}
