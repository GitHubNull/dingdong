/**
 * 粘贴智能解析（对标 TurboHammer 配置页）：
 * 支持 curl 命令与原始 HTTP 请求报文，统一输出后端可解析的原始报文文本。
 */

const REQUEST_LINE = /^\S+\s+\S+\s+HTTP\/\d(?:\.\d)?$/i

export function parsePastedRequest(input: string): string | null {
  const text = input.trim()
  if (!text) return null
  if (/^curl\s/i.test(text)) {
    return parseCurl(text)
  }
  const firstLine = text.split(/\r?\n/, 1)[0]?.trim() ?? ''
  if (REQUEST_LINE.test(firstLine)) {
    return normalizeRawRequest(text)
  }
  return null
}

function normalizeRawRequest(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
  // 后端按 \r\n\r\n 切分头与正文：无分隔符时补齐空行。
  if (normalized.includes('\r\n\r\n')) return normalized
  return normalized + (normalized.endsWith('\r\n') ? '\r\n' : '\r\n\r\n')
}

interface CurlParts {
  method: string
  url: string
  headers: Array<[string, string]>
  body: string | null
}

function parseCurl(command: string): string | null {
  const parts = splitShellTokens(command.replace(/\s+/g, ' ').trim())
  if (parts.length < 2) return null
  const curl: CurlParts = { method: '', url: '', headers: [], body: null }

  for (let index = 1; index < parts.length; index += 1) {
    const token = parts[index]
    const flag = token.startsWith('-') ? token : null
    if (flag === '--url') {
      curl.url = parts[++index] ?? ''
      continue
    }
    if (flag === '--request' || flag === '-X') {
      curl.method = (parts[++index] ?? '').toUpperCase()
      continue
    }
    if (flag === '--header' || flag === '-H') {
      const header = parts[++index] ?? ''
      const colon = header.indexOf(':')
      if (colon > 0) {
        curl.headers.push([header.slice(0, colon).trim(), header.slice(colon + 1).trim()])
      }
      continue
    }
    if (
      flag === '--data' || flag === '--data-raw' || flag === '--data-binary' ||
      flag === '--data-ascii' || flag === '-d' || flag === '--form' || flag === '-F'
    ) {
      curl.body = (curl.body ?? '') + (parts[++index] ?? '')
      if (!curl.method) curl.method = flag === '--form' || flag === '-F' ? 'POST' : 'POST'
      continue
    }
    if (flag === '--get' || flag === '-G') {
      curl.method = 'GET'
      continue
    }
    // 未知开关：已知带值开关跳过一个值，其余（--x=y / 布尔簇）直接跳过。
    if (flag) {
      if (!flag.includes('=') && VALUE_FLAGS.has(flag)) index += 1
      continue
    }
    if (!curl.url) curl.url = token
  }

  if (!curl.url) return null
  const method = curl.method || (curl.body !== null ? 'POST' : 'GET')
  const url = absolutizeUrl(curl.url)
  const lines = [`${method} ${url} HTTP/1.1`]
  for (const [key, value] of curl.headers) {
    lines.push(`${key}: ${value}`)
  }
  if (curl.body !== null && !hasHeader(curl.headers, 'content-type')) {
    lines.push('Content-Type: application/x-www-form-urlencoded')
  }
  return lines.join('\r\n') + '\r\n\r\n' + (curl.body ?? '')
}

function hasHeader(headers: Array<[string, string]>, name: string): boolean {
  return headers.some(([key]) => key.toLowerCase() === name)
}

const VALUE_FLAGS = new Set([
  '-o', '--output', '-u', '--user', '-x', '--proxy', '--proxy-user',
  '--connect-timeout', '-m', '--max-time', '--retry', '--retry-delay',
  '--resolve', '--cacert', '--cert', '--key', '--limit-rate', '-r', '--range'
])

function absolutizeUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  return `http://${url}`
}

/** 按空白切分并处理单/双引号包裹（支持反斜杠转义），足够覆盖常见 curl 粘贴。 */
function splitShellTokens(command: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quote: "'" | '"' | null = null
  let hasContent = false

  for (let index = 0; index < command.length; index += 1) {
    const char = command[index]
    if (quote) {
      if (char === quote) {
        quote = null
      } else if (char === '\\' && quote === '"' && index + 1 < command.length) {
        current += command[++index]
      } else {
        current += char
      }
      hasContent = true
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      hasContent = true
      continue
    }
    if (/\s/.test(char)) {
      if (hasContent) tokens.push(current)
      current = ''
      hasContent = false
      continue
    }
    if (char === '\\' && index + 1 < command.length) {
      current += command[++index]
      hasContent = true
      continue
    }
    current += char
    hasContent = true
  }
  if (hasContent) tokens.push(current)
  return tokens
}
