import type { RequestItem } from '../services/api'
import { formatRequestUrl } from '../utils/request-utils'
import type { FilterConfig, TriStateFilter } from './requestFilterTypes'

type FilterableRequest = RequestItem & {
  hasBodyParams?: boolean
  hasResponse?: boolean
}

export interface NumericRange {
  min: number
  max: number
}

export interface ListenerPortExpression {
  ranges: NumericRange[]
  unknown: boolean
}

function parseRanges(
  expression: string,
  minimum: number,
  maximum: number,
  allowUnknown = false
): ListenerPortExpression | null {
  const result: ListenerPortExpression = { ranges: [], unknown: false }
  if (!expression.trim()) return result

  for (const rawPart of expression.split(',')) {
    const part = rawPart.trim()
    if (allowUnknown && part.toLowerCase() === 'unknown') {
      result.unknown = true
      continue
    }
    const match = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match) return null
    const min = Number(match[1])
    const max = match[2] === undefined ? min : Number(match[2])
    if (min < minimum || max > maximum || min > max) return null
    result.ranges.push({ min, max })
  }
  return result
}

export function parseStatusExpression(expression: string): NumericRange[] | null {
  return parseRanges(expression, 100, 599)?.ranges ?? null
}

export function parseListenerPorts(expression: string): ListenerPortExpression | null {
  return parseRanges(expression, 1, 65535, true)
}

export function normalizeMimeType(value: string | undefined): string {
  return (value || '').split(';', 1)[0].trim().toLowerCase()
}

export function normalizeExtension(value: string | null | undefined): string {
  const extension = value?.trim().toLowerCase() || ''
  if (!extension || extension === '(none)') return '(none)'
  return extension.replace(/^\.+/, '') || '(none)'
}

function getHeader(headers: Record<string, string> | undefined, name: string): string {
  const entry = Object.entries(headers || {}).find(([key]) => key.toLowerCase() === name)
  return entry?.[1]?.toString() || ''
}

function getMimeCategory(mime: string): string {
  if (mime.includes('html')) return 'html'
  if (mime.includes('javascript') || mime.includes('ecmascript')) return 'script'
  if (mime.includes('xml') || mime.includes('json')) return 'xml'
  if (mime.includes('css')) return 'css'
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('text/')) return 'text'
  return 'binary'
}

function matchesTriState(actual: boolean, expected: TriStateFilter | undefined): boolean {
  return !expected || expected === 'any' || (expected === 'yes' ? actual : !actual)
}

function matchesMime(request: FilterableRequest, filters: FilterConfig): boolean {
  const categories = filters.mimeTypes ?? []
  const custom = normalizeMimeType(filters.customMime)
  if (categories.length === 0 && !custom) return true

  const requestMime = normalizeMimeType(getHeader(request.headers, 'content-type'))
  // 列表行不携带响应头，响应 MIME 回退到列表 SQL 派生的 contentType
  const responseMime = normalizeMimeType(
    getHeader(request.responseHeaders, 'content-type')
      || (request.hasResponse !== false ? request.contentType : '')
  )
  const source = filters.mimeSource ?? 'either'
  const mimes = source === 'request'
    ? [requestMime]
    : source === 'response' ? [responseMime] : [requestMime, responseMime]

  return mimes.some(mime => {
    if (!mime) return false
    const categoryMatches = categories.length === 0 || categories.includes(getMimeCategory(mime))
    return categoryMatches && (!custom || mime.includes(custom))
  })
}

function matchesExtensions(request: FilterableRequest, filters: FilterConfig): boolean {
  const extension = normalizeExtension(request.fileExtension)
  const hidden = new Set((filters.extensionHide ?? []).map(normalizeExtension))
  if (hidden.has(extension)) return false
  const shown = new Set((filters.extensionShow ?? []).map(normalizeExtension))
  return shown.size === 0 || shown.has(extension)
}

function matchesNote(request: FilterableRequest, filters: FilterConfig): boolean {
  const note = request.note || request.notes || request.comment || ''
  const condition = filters.noteCondition ?? 'any'
  if (condition === 'with' && !note.trim()) return false
  if (condition === 'without' && note.trim()) return false
  const term = (filters.noteSearch ?? '').trim().toLowerCase()
  return !term || note.toLowerCase().includes(term)
}

function matchesColor(request: FilterableRequest, colors: string[] | undefined): boolean {
  if (!colors?.length) return true
  const selected = new Set(colors.map(color => color.trim().toLowerCase()))
  const color = request.colorMark?.trim() || request.color?.trim() || ''
  return selected.has(color ? color.toLowerCase() : 'none')
}

function matchesListener(port: number | null | undefined, expression: ListenerPortExpression): boolean {
  if (port === undefined || port === null) return expression.unknown
  return expression.ranges.some(range => port >= range.min && port <= range.max)
}

/**
 * 应用所有本地条件。advancedSearch、inScopeOnly 和 script 由远程匹配结果叠加，
 * 此函数不会解释或执行这些条件。
 */
export function filterRequests(requests: RequestItem[], filters: FilterConfig): RequestItem[] {
  let result = [...requests]

  if (filters.search.trim()) {
    const searchTerm = filters.search.toLowerCase().trim()
    result = result.filter(request => {
      const url = formatRequestUrl(request, 1000).toLowerCase()
      const method = request.method?.toLowerCase() || ''
      const host = request.host?.toLowerCase() || ''
      const path = request.path?.toLowerCase() || ''
      return url.includes(searchTerm) || method.includes(searchTerm) ||
        host.includes(searchTerm) || path.includes(searchTerm)
    })
  }

  if (filters.method.length) {
    const methods = new Set(filters.method)
    result = result.filter(request => methods.has(request.method))
  }

  if (filters.source) {
    const pluginName = filters.pluginName.trim().toLowerCase()
    result = result.filter(request => {
      const source = request.source || 'proxy'
      if (filters.source === 'plugin') {
        if (!source.toLowerCase().startsWith('plugin:')) return false
        return !pluginName || source.slice('plugin:'.length).toLowerCase() === pluginName
      }
      return source === filters.source
    })
  }

  if (filters.host.trim()) {
    const hostTerm = filters.host.toLowerCase().trim()
    result = result.filter(request => (request.host?.toLowerCase() || '').includes(hostTerm))
  }

  if (filters.statusCode.length) {
    const ranges = filters.statusCode.map(entry => {
      if (entry.includes('-')) {
        const [min, max] = entry.split('-').map(value => parseInt(value.trim()))
        return { min, max }
      }
      const exact = parseInt(entry)
      return { min: exact, max: exact }
    })
    result = result.filter(request => {
      const status = request.statusCode || 0
      return ranges.some(range => status >= range.min && status <= range.max)
    })
  }

  if (filters.advancedMode !== 'settings') return result

  if (filters.contentType.trim()) {
    const term = filters.contentType.toLowerCase().trim()
    result = result.filter(request => {
      const requestType = getHeader(request.headers, 'content-type').toLowerCase()
      const responseType = getHeader(request.responseHeaders, 'content-type').toLowerCase()
      return requestType.includes(term) || responseType.includes(term)
    })
  }

  if (filters.timeRange?.start || filters.timeRange?.end) {
    result = result.filter(request => {
      const timestamp = new Date(request.timestamp).getTime()
      const start = filters.timeRange?.start?.getTime()
      const end = filters.timeRange?.end?.getTime()
      if (start && timestamp < start) return false
      if (end && timestamp > end) return false
      return true
    })
  }

  if (filters.sizeRange?.min !== undefined || filters.sizeRange?.max !== undefined) {
    result = result.filter(request => {
      const size = getRequestTotalSize(request)
      if (filters.sizeRange?.min !== undefined && size < filters.sizeRange.min) return false
      if (filters.sizeRange?.max !== undefined && size > filters.sizeRange.max) return false
      return true
    })
  }

  if (filters.response && filters.response !== 'any') {
    result = result.filter(request => filters.response === 'present'
      ? (request as FilterableRequest).hasResponse === true
      : (request as FilterableRequest).hasResponse !== true)
  }

  result = result.filter(rawRequest => {
    const request = rawRequest as FilterableRequest
    return matchesTriState(request.hasParams || request.hasBodyParams === true, filters.parameterized) &&
      matchesTriState(request.hasParams, filters.urlParams) &&
      matchesTriState(request.hasBodyParams === true, filters.bodyParams)
  })

  result = result.filter(request => matchesMime(request, filters))

  if (filters.statusExpression?.trim()) {
    const ranges = parseStatusExpression(filters.statusExpression)
    result = ranges === null ? [] : result.filter(request => ranges.some(range => {
      const status = request.statusCode || 0
      return status >= range.min && status <= range.max
    }))
  }

  result = result.filter(request => matchesExtensions(request, filters))
  result = result.filter(request => matchesNote(request, filters))
  result = result.filter(request => matchesColor(request, filters.colors))

  if (filters.listenerPorts?.trim()) {
    const expression = parseListenerPorts(filters.listenerPorts)
    result = expression === null ? [] : result.filter(request => {
      const port = request.listenPort as number | null | undefined
      return matchesListener(port, expression)
    })
  }

  return result
}

export function getRequestTotalSize(request: RequestItem): number {
  let size = 0
  if (request.headers) {
    Object.entries(request.headers).forEach(([key, value]) => {
      size += key.length + String(value).length + 4
    })
  }
  if (request.requestBody) {
    size += typeof request.requestBody === 'string'
      ? new TextEncoder().encode(request.requestBody).length
      : 0
  }
  if (request.responseHeaders) {
    Object.entries(request.responseHeaders).forEach(([key, value]) => {
      size += key.length + String(value).length + 4
    })
  }
  if (request.responseBody) {
    size += typeof request.responseBody === 'string'
      ? new TextEncoder().encode(request.responseBody).length
      : 0
  }
  return size
}
