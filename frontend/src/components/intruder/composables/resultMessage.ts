import type { IntruderBaseRequest, IntruderResultRow, RequestItem } from '@/services/api'
import { base64ToBytes, decodeResponseBody } from '@/utils/encoding'
import { parseMessageBytes } from '@/components/repeater/composables/messageBytes'
import type { IntruderRun } from '@/stores/intruderRunModel'

export interface ResultMessage {
  request: RequestItem | null
  response: RequestItem | null
  requestNote: string | null
  responseNote: string | null
  approximate: boolean
  error: string | null
}

function splitUrl(url: string): { host: string; path: string; isTLS: boolean } {
  try {
    const parsed = new URL(url)
    return {
      host: parsed.host,
      path: `${parsed.pathname}${parsed.search}`,
      isTLS: parsed.protocol === 'https:'
    }
  } catch {
    return { host: '', path: url, isTLS: false }
  }
}

function header(headers: Record<string, string>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? entry[1] : ''
}

function seedRequest(
  base: IntruderBaseRequest,
  run: IntruderRun,
  row: IntruderResultRow
): RequestItem {
  const { host, path, isTLS } = splitUrl(base.url)
  return {
    id: `intruder-${run.attackId}-${row.index}`,
    dataSequence: row.index,
    method: base.method,
    host,
    targetPort: isTLS ? 443 : 80,
    url: base.url,
    path,
    statusCode: 0,
    dateTime: new Date(run.startedAt),
    timestamp: new Date(run.startedAt),
    responseLength: row.length,
    contentType: '',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS,
    duration: row.durationMs,
    headers: { ...base.headers },
    requestBody: base.body
  }
}

export function buildResultMessage(row: IntruderResultRow, run: IntruderRun): ResultMessage {
  const seed = seedRequest(run.baseRequest, run, row)
  let request: RequestItem | null = seed
  let requestNote: string | null = null
  let approximate = false

  if (row.requestBase64) {
    const bytes = base64ToBytes(row.requestBase64)
    const parsed = bytes ? parseMessageBytes(seed, 'request', bytes) : null
    if (parsed) {
      request = parsed
    } else {
      approximate = true
      requestNote = '原始请求解析失败，按目标模板近似展示'
    }
  } else {
    approximate = true
    requestNote = run.storeRequests
      ? '本次结果未携带请求报文，按目标模板近似展示'
      : '未记录请求报文（Settings → Attack results → Store requests 关闭），按目标模板近似展示'
  }

  const contentType = header(row.responseHeaders ?? {}, 'content-type')
  const hasResponse = !row.error && row.statusCode > 0
  const response: RequestItem | null = hasResponse
    ? {
        ...seed,
        statusCode: row.statusCode,
        hasResponse: true,
        responseHeaders: row.responseHeaders ?? {},
        responseBody: decodeResponseBody(row.responseBodyBase64 ?? '', contentType),
        responseBodyBase64: row.responseBodyBase64 || undefined,
        responseLength: row.length,
        contentType
      }
    : null

  let responseNote: string | null = null
  if (hasResponse && !row.responseBodyBase64 && row.length > 0) {
    responseNote = '响应正文未记录（Settings → Attack results → Store responses 关闭）'
  }

  return {
    request,
    response,
    requestNote,
    responseNote,
    approximate,
    error: row.error ?? null
  }
}
