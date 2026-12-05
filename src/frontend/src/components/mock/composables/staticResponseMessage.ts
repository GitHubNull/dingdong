import type { MockRule, RequestItem } from '@/services/api'
import { decodeResponseBody } from '@/utils/encoding'
import { parseMessageBytes } from '@/components/repeater/composables/messageBytes'

export function staticResponseMessage(rule: MockRule): RequestItem {
  const response = rule.response.type === 'static' ? rule.response : null
  const headers = response?.headers ?? {}
  const contentType = entriesOf(headers).find(
    ([name]) => name.toLowerCase() === 'content-type'
  )?.[1] ?? ''
  return {
    id: `mock-${rule.id}`,
    dataSequence: 0,
    method: 'GET',
    host: 'mock.local',
    targetPort: 80,
    url: 'http://mock.local/',
    path: '/',
    statusCode: response?.status ?? 200,
    dateTime: new Date(0),
    responseLength: 0,
    contentType,
    hasParams: false,
    hasBodyParams: false,
    hasResponse: true,
    isModified: false,
    isTLS: false,
    timestamp: new Date(0),
    duration: 0,
    headers: {},
    requestBody: '',
    responseHeaders: { ...headers },
    responseBody: decodeResponseBody(response?.bodyBase64 ?? '', contentType),
    responseBodyBase64: response?.bodyBase64 ?? ''
  }
}

export function applyStaticResponseBytes(rule: MockRule, bytes: Uint8Array): MockRule | null {
  if (rule.response.type !== 'static') return null
  const parsed = parseMessageBytes(staticResponseMessage(rule), 'response', bytes)
  if (!parsed) return null
  return {
    ...rule,
    response: {
      ...rule.response,
      status: parsed.statusCode,
      headers: parsed.responseHeaders ?? {},
      bodyBase64: parsed.responseBodyBase64 ?? ''
    }
  }
}

function entriesOf(headers: Record<string, string>): [string, string][] {
  return Object.entries(headers)
}
