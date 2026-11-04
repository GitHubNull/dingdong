/**
 * 入侵器请求模板与 § 位置标记。
 * 位置 = 结构化字段内的 UTF-8 字节偏移（与后端 splice 约定一致），
 * 前端在渲染/解析时完成 JS 字符串下标 ↔ UTF-8 字节偏移的换算。
 */

import type { IntruderBaseRequest, IntruderPosition, PositionField } from '@/services/api'

export interface FieldSpan {
  field: PositionField
  start: number
  end: number
}

export interface RenderedMarker {
  start: number
  end: number
  positionIndex: number
}

export interface RenderedTemplate {
  text: string
  markers: RenderedMarker[]
}

export interface ParsedTemplate {
  request: IntruderBaseRequest
  positions: IntruderPosition[]
  fields: FieldSpan[]
}

const MARKER = '§'

/** JS 字符串每个下标处的 UTF-8 前缀字节长度。 */
export function byteOffsets(text: string): number[] {
  const offsets = new Array<number>(text.length + 1)
  const encoder = new TextEncoder()
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    offsets[i] = bytes
    bytes += encoder.encode(text[i]).length
  }
  offsets[text.length] = bytes
  return offsets
}

function byteToCharIndex(text: string, byteOffset: number): number {
  const encoder = new TextEncoder()
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    if (bytes >= byteOffset) return i
    bytes += encoder.encode(text[i]).length
  }
  return text.length
}

function injectMarkers(value: string, positions: IntruderPosition[]): string {
  const sorted = [...positions].sort((a, b) => b.start - a.start)
  let result = value
  for (const position of sorted) {
    const start = byteToCharIndex(value, position.start)
    const end = byteToCharIndex(value, position.end)
    result = result.slice(0, start) + MARKER + result.slice(start, end) + MARKER + result.slice(end)
  }
  return result
}

export function renderTemplate(
  request: IntruderBaseRequest,
  positions: IntruderPosition[]
): RenderedTemplate {
  const byField = new Map<PositionField, IntruderPosition[]>()
  for (const position of positions) {
    const list = byField.get(position.field) ?? []
    list.push(position)
    byField.set(position.field, list)
  }
  const inject = (value: string, field: PositionField | null): string =>
    field ? injectMarkers(value, byField.get(field) ?? []) : value

  const method = inject(request.method, 'method')
  const url = inject(request.url, 'url')
  const headerLines = Object.entries(request.headers).map(
    ([name, value]) => `${name}: ${inject(value, `header:${name}`)}`
  )
  const body = inject(request.body, 'body')
  const text = [`${method} ${url}`, ...headerLines, '', body].join('\n')
  return { text, markers: scanMarkers(text) }
}

/** 扫描渲染文本中的 § 对，返回高亮区间（含标记符本身）。 */
function scanMarkers(text: string): RenderedMarker[] {
  const markers: RenderedMarker[] = []
  let open = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== MARKER) continue
    if (open < 0) {
      open = i
    } else {
      markers.push({ start: open, end: i + 1, positionIndex: markers.length })
      open = -1
    }
  }
  return markers
}

/** 剥离 § 标记，返回干净文本与标记区间（基于干净文本的字符串下标，成对）。 */
export function stripMarkers(text: string): { text: string; spans: Array<[number, number]> } {
  let stripped = ''
  const spans: Array<[number, number]> = []
  let open = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === MARKER) {
      if (open < 0) {
        open = stripped.length
      } else {
        spans.push([open, stripped.length])
        open = -1
      }
    } else {
      stripped += text[i]
    }
  }
  return { text: stripped, spans }
}

export function parseTemplate(rawText: string): ParsedTemplate {
  const { text, spans } = stripMarkers(rawText)
  const lines = text.split('\n')
  const fields: FieldSpan[] = []
  const headers: Record<string, string> = {}
  let cursor = 0

  const requestLine = lines[0] ?? ''
  const firstSpace = requestLine.indexOf(' ')
  const secondSpace = requestLine.indexOf(' ', firstSpace + 1)
  const method = requestLine.slice(0, firstSpace > 0 ? firstSpace : requestLine.length)
  const url =
    firstSpace > 0
      ? requestLine.slice(firstSpace + 1, secondSpace > 0 ? secondSpace : requestLine.length)
      : ''
  fields.push({ field: 'method', start: 0, end: method.length })
  if (firstSpace > 0) {
    fields.push({ field: 'url', start: firstSpace + 1, end: firstSpace + 1 + url.length })
  }
  cursor = requestLine.length + 1

  let lineIndex = 1
  while (lineIndex < lines.length && lines[lineIndex] !== '') {
    const line = lines[lineIndex]
    const colon = line.indexOf(':')
    if (colon > 0) {
      const name = line.slice(0, colon).trim()
      const value = line.slice(colon + 1).trimStart()
      const valueStart = cursor + colon + 1 + (line.slice(colon + 1).length - value.length)
      headers[name] = value
      fields.push({ field: `header:${name}`, start: valueStart, end: valueStart + value.length })
    }
    cursor += line.length + 1
    lineIndex += 1
  }
  const bodyStart = cursor + 1
  const body = lines.slice(lineIndex + 1).join('\n')
  if (body.length > 0 || lineIndex < lines.length) {
    fields.push({ field: 'body', start: bodyStart, end: bodyStart + body.length })
  }

  const positions: IntruderPosition[] = []
  for (const [spanStart, spanEnd] of spans) {
    const field = fields.find((candidate) => spanStart >= candidate.start && spanEnd <= candidate.end)
    if (!field) continue
    const fieldText = text.slice(field.start, field.end)
    const offsets = byteOffsets(fieldText)
    const byteStart = offsets[spanStart - field.start]
    const byteEnd = offsets[spanEnd - field.start]
    positions.push({ field: field.field, start: byteStart, end: byteEnd })
  }

  return {
    request: { method, url, headers, body },
    positions,
    fields
  }
}

/** Auto §：自动标记 URL query 值、Cookie 值、表单正文值与 JSON 基本值。 */
export function autoPositions(request: IntruderBaseRequest): IntruderPosition[] {
  const positions: IntruderPosition[] = []
  collectQueryValuePositions(request.url, 'url', positions)
  for (const [name, value] of Object.entries(request.headers)) {
    if (name.toLowerCase() === 'cookie') {
      collectCookiePositions(value, `header:${name}`, positions)
    }
  }
  const contentType = Object.entries(request.headers).find(([name]) =>
    name.toLowerCase().includes('content-type')
  )?.[1]
  if (contentType?.includes('application/x-www-form-urlencoded')) {
    collectQueryValuePositions(request.body, 'body', positions)
  } else if (contentType?.includes('json')) {
    collectJsonValuePositions(request.body, positions)
  }
  return positions
}

function collectQueryValuePositions(text: string, field: PositionField, out: IntruderPosition[]): void {
  const offsets = byteOffsets(text)
  const pattern = /(^|[?&])[^=&]*=([^&]*)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const valueStart = match.index + match[0].length - match[2].length
    out.push({ field, start: offsets[valueStart], end: offsets[valueStart + match[2].length] })
  }
}

function collectCookiePositions(value: string, field: PositionField, out: IntruderPosition[]): void {
  const offsets = byteOffsets(value)
  for (const part of value.split(/; /)) {
    const equal = part.indexOf('=')
    if (equal <= 0) continue
    const valueStart = value.indexOf(part) + equal + 1
    out.push({ field, start: offsets[valueStart], end: offsets[valueStart + part.length - equal - 1] })
  }
}

function collectJsonValuePositions(body: string, out: IntruderPosition[]): void {
  const offsets = byteOffsets(body)
  const pattern = /"(?:[^"\\]|\\.)+"\s*:\s*("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false|null)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(body)) !== null) {
    const valueStart = match.index + match[0].length - match[1].length
    out.push({ field: 'body', start: offsets[valueStart], end: offsets[valueStart + match[1].length] })
  }
}

export function clearMarkers(text: string): string {
  return stripMarkers(text).text
}

/** 扫描含 § 的渲染文本，返回高亮区间（编辑器底衬用）。 */
export function markersFromText(text: string): RenderedMarker[] {
  return scanMarkers(text)
}

/** 把选区（渲染文本的字符串下标）转成位置；选区须完整落在某个字段内。 */
export function positionFromSelection(
  rawText: string,
  selectionStart: number,
  selectionEnd: number
): IntruderPosition | null {
  if (selectionStart >= selectionEnd) return null
  const parsed = parseTemplate(rawText)
  const { text } = stripMarkers(rawText)
  const field = parsed.fields.find(
    (candidate) => selectionStart >= candidate.start && selectionEnd <= candidate.end
  )
  if (!field) return null
  const fieldText = text.slice(field.start, field.end)
  const offsets = byteOffsets(fieldText)
  const start = offsets[selectionStart - field.start]
  const end = offsets[selectionEnd - field.start]
  if (start === undefined || end === undefined) return null
  return { field: field.field, start, end }
}
