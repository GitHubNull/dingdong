import { i18n } from '@/i18n'
import type { IntruderBaseRequest } from '@/services/api'

export interface TemplateHeaderSpan {
  name: string
  nameStart: number
  valueStart: number
  valueEnd: number
}

export interface TemplateLayout {
  request: IntruderBaseRequest
  methodStart: number
  methodEnd: number
  urlStart: number
  urlEnd: number
  headers: TemplateHeaderSpan[]
  bodyStart: number
  bodyEnd: number
  errors: string[]
}

export interface ValueRange {
  start: number
  end: number
}

interface LineInfo {
  start: number
  contentEnd: number
  nextStart: number
}

/** 按 \n 切行，去掉行尾 \r；返回原始文本中的下标，供任意选区映射。 */
function lineTable(text: string): LineInfo[] {
  const lines: LineInfo[] = []
  let start = 0
  for (;;) {
    const newline = text.indexOf('\n', start)
    const end = newline === -1 ? text.length : newline
    const contentEnd = end > start && text[end - 1] === '\r' ? end - 1 : end
    lines.push({ start, contentEnd, nextStart: newline === -1 ? text.length : newline + 1 })
    if (newline === -1) break
    start = newline + 1
  }
  return lines
}

function tokenize(line: string): ValueRange[] {
  const tokens: ValueRange[] = []
  const pattern = /\S+/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(line)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length })
  }
  return tokens
}

/**
 * 解析干净模板（无 §）：METHOD URL [HTTP/x] + 请求头 + 空行 + 正文。
 * 规则与后端 raw_template 保持一致；返回字符下标用于编辑器选区/自动标记。
 */
export function parseRequestTemplate(clean: string): TemplateLayout {
  const t = i18n.global.t
  const errors: string[] = []
  const lines = lineTable(clean)
  const requestLine = lines[0]
  const requestText = clean.slice(requestLine.start, requestLine.contentEnd)
  const tokens = tokenize(requestText)
  const methodToken = tokens[0]
  const urlToken = tokens[1]
  const versionToken = tokens[2]
  const method = methodToken ? requestText.slice(methodToken.start, methodToken.end) : ''
  const url = urlToken ? requestText.slice(urlToken.start, urlToken.end) : ''
  if (!method) errors.push(t('intruder.parse.missingMethod'))
  else if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(method)) {
    errors.push(t('intruder.parse.invalidMethod', { method }))
  }
  if (!url) errors.push(t('intruder.parse.missingUrl'))
  if (tokens.length > 3) errors.push(t('intruder.parse.tooManyFields'))
  if (versionToken) {
    const version = requestText.slice(versionToken.start, versionToken.end)
    if (!version.startsWith('HTTP/')) {
      errors.push(t('intruder.parse.invalidVersion', { version }))
    }
  }
  if (url) {
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.push(t('intruder.parse.urlNotAbsolute'))
      }
    } catch {
      errors.push(t('intruder.parse.urlNotAbsolute'))
    }
  }

  const headers: Record<string, string> = {}
  const headerSpans: TemplateHeaderSpan[] = []
  const seen = new Set<string>()
  let bodyStart = clean.length
  let index = 1
  for (; index < lines.length; index++) {
    const line = lines[index]
    if (line.contentEnd === line.start) {
      bodyStart = line.nextStart
      index += 1
      break
    }
    const lineText = clean.slice(line.start, line.contentEnd)
    if (lineText.startsWith(' ') || lineText.startsWith('\t')) {
      errors.push(t('intruder.parse.foldedHeader'))
      continue
    }
    const colon = lineText.indexOf(':')
    if (colon <= 0) {
      errors.push(t('intruder.parse.headerNoColon', { line: lineText }))
      continue
    }
    const rawName = lineText.slice(0, colon)
    const rawValue = lineText.slice(colon + 1)
    const name = rawName.trim()
    const value = rawValue.trim()
    if (!name) {
      errors.push(t('intruder.parse.emptyHeaderName'))
      continue
    }
    if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) {
      errors.push(t('intruder.parse.invalidHeaderName', { name }))
      continue
    }
    const lower = name.toLowerCase()
    if (seen.has(lower)) {
      errors.push(t('intruder.parse.duplicateHeader', { name }))
      continue
    }
    seen.add(lower)
    const nameLeading = rawName.length - rawName.trimStart().length
    const valueLeading = rawValue.length - rawValue.trimStart().length
    const nameStart = line.start + nameLeading
    const valueStart = line.start + colon + 1 + valueLeading
    headers[name] = value
    headerSpans.push({ name, nameStart, valueStart, valueEnd: valueStart + value.length })
  }
  if (index >= lines.length) {
    bodyStart = clean.length
  }
  const body = clean.slice(bodyStart, clean.length)
  const request: IntruderBaseRequest = { method, url, headers, body }
  return {
    request,
    methodStart: requestLine.start + (methodToken?.start ?? 0),
    methodEnd: requestLine.start + (methodToken?.end ?? 0),
    urlStart: requestLine.start + (urlToken?.start ?? 0),
    urlEnd: requestLine.start + (urlToken?.end ?? 0),
    headers: headerSpans,
    bodyStart,
    bodyEnd: clean.length,
    errors
  }
}

function headerValue(layout: TemplateLayout, name: string): string {
  const entry = Object.entries(layout.request.headers).find(
    ([key]) => key.toLowerCase() === name
  )
  return entry ? entry[1] : ''
}

/** Auto §：query 值、Cookie 值、表单值、JSON 基本值（干净文本字符下标）。 */
export function autoRanges(layout: TemplateLayout): ValueRange[] {
  const ranges: ValueRange[] = []
  const url = layout.request.url
  const queryIndex = url.indexOf('?')
  if (queryIndex >= 0) {
    const query = url.slice(queryIndex + 1)
    const pattern = /(^|&)([^=&]*)=([^&]*)/g
    let match: RegExpExecArray | null
    while ((match = pattern.exec(query)) !== null) {
      const valueStart = queryIndex + 1 + match.index + match[0].length - match[3].length
      ranges.push({
        start: layout.urlStart + valueStart,
        end: layout.urlStart + valueStart + match[3].length
      })
    }
  }

  for (const header of layout.headers) {
    if (header.name.toLowerCase() !== 'cookie') continue
    const value = layout.request.headers[header.name] ?? ''
    let searchFrom = 0
    for (const part of value.split('; ')) {
      const equal = part.indexOf('=')
      const partStart = value.indexOf(part, searchFrom)
      searchFrom = partStart + part.length
      if (equal <= 0 || partStart < 0) continue
      const valueStart = partStart + equal + 1
      const valueEnd = partStart + part.length
      ranges.push({
        start: header.valueStart + valueStart,
        end: header.valueStart + valueEnd
      })
    }
  }

  const contentType = headerValue(layout, 'content-type')
  const body = layout.request.body
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const pattern = /(^|&)([^=&]*)=([^&]*)/g
    let match: RegExpExecArray | null
    while ((match = pattern.exec(body)) !== null) {
      const valueStart = match.index + match[0].length - match[3].length
      ranges.push({
        start: layout.bodyStart + valueStart,
        end: layout.bodyStart + valueStart + match[3].length
      })
    }
  } else if (contentType.includes('json')) {
    const pattern = /"(?:[^"\\]|\\.)+"\s*:\s*("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false|null)/g
    let match: RegExpExecArray | null
    while ((match = pattern.exec(body)) !== null) {
      const valueStart = match.index + match[0].length - match[1].length
      ranges.push({
        start: layout.bodyStart + valueStart,
        end: layout.bodyStart + valueStart + match[1].length
      })
    }
  }
  return ranges
}
