/**
 * 手动流水线纯函数工具：图筛选、结果→只读合成报文、绑定重放条目构造。
 * 合成报文只用于展示/构造重放条目，绝不修改或替换源 RequestItem。
 */

import type {
  ManualPipelineBinding,
  PipelineConfig,
  PipelineDirection,
  PipelineGraph,
  PipelineManualRunResult,
  PipelineManualSide,
  RequestItem
} from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'
import { bytesToBodyString } from '@/components/repeater/composables/messageBytes'
import { newRepeaterEntryId } from '@/utils/repeaterEntryId'

export function directionMatches(direction: PipelineDirection, side: PipelineManualSide): boolean {
  return direction === 'both' || direction === side
}

/** 可选手动图：hook=manual && enabled && 方向匹配 side；支持名称/ID 搜索。 */
export function eligibleManualGraphs(
  config: PipelineConfig | null | undefined,
  side: PipelineManualSide,
  query = ''
): PipelineGraph[] {
  const graphs = config && Array.isArray(config.graphs) ? config.graphs : []
  const needle = query.trim().toLowerCase()
  return graphs.filter((graph) => {
    if (graph.hook !== 'manual' || !graph.enabled) return false
    if (!directionMatches(graph.direction, side)) return false
    if (!needle) return true
    return [graph.name, graph.id].some((field) =>
      String(field || '')
        .toLowerCase()
        .includes(needle)
    )
  })
}

function headerValue(headers: Record<string, unknown> | undefined, name: string): string {
  if (!headers) return ''
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  if (!entry) return ''
  const value = entry[1]
  return Array.isArray(value) ? value.join(', ') : String(value ?? '')
}

function parseUrlFields(
  url: string,
  fallback: RequestItem
): Pick<RequestItem, 'host' | 'path' | 'targetPort' | 'isTLS' | 'hasParams'> {
  try {
    const parsed = new URL(url)
    const defaultPort = parsed.protocol === 'https:' ? 443 : parsed.protocol === 'http:' ? 80 : 0
    return {
      host: parsed.hostname,
      path: `${parsed.pathname}${parsed.search}`,
      targetPort: parsed.port ? Number(parsed.port) : defaultPort,
      isTLS: parsed.protocol === 'https:',
      hasParams: parsed.search.length > 1
    }
  } catch {
    return {
      host: fallback.host,
      path: fallback.path,
      targetPort: fallback.targetPort,
      isTLS: fallback.isTLS,
      hasParams: fallback.hasParams
    }
  }
}

/** 基于源 RequestItem 构造只读合成报文（不修改源对象）。 */
export function resultToSyntheticMessage(
  source: RequestItem,
  result: PipelineManualRunResult,
  side: PipelineManualSide
): RequestItem {
  const headers: Record<string, string> = Object.fromEntries(
    Object.entries(result.headers || {}).map(([key, value]) => [key, String(value ?? '')])
  )
  const contentType = headerValue(headers, 'content-type')
  const bodyBytes = base64ToBytes(result.bodyBase64 || '') ?? new Uint8Array()
  const bodyText = bytesToBodyString(bodyBytes, contentType)
  const cleared = {
    bodyDecoded: undefined,
    decodedBy: undefined,
    decodedRequestBodyBase64: undefined,
    decodedResponseBodyBase64: undefined,
    editedByHex: false
  }
  if (side === 'request') {
    return {
      ...source,
      ...cleared,
      method: result.method,
      url: result.url,
      ...parseUrlFields(result.url, source),
      headers,
      contentType,
      requestBody: bodyText,
      requestBodyBase64: result.bodyBase64 || '',
      requestSize: bodyBytes.length
    }
  }
  return {
    ...source,
    ...cleared,
    statusCode: result.statusCode,
    responseHeaders: headers,
    contentType,
    responseBody: bodyText,
    responseBodyBase64: result.bodyBase64 || ''
  }
}

/** 构造绑定重放条目：明文正文 + manualPipeline 绑定、清响应/插件解码字段、新重放 id。 */
export function buildBoundRepeaterRequest(
  source: RequestItem,
  result: PipelineManualRunResult,
  binding: ManualPipelineBinding
): RequestItem {
  const encryptGraphId = String(binding.encryptGraphId ?? '').trim()
  if (!encryptGraphId) throw new Error('缺少加密图 ID')
  const synthetic = resultToSyntheticMessage(source, result, 'request')
  try {
    new URL(synthetic.url)
  } catch {
    throw new Error('处理结果 URL 非法，无法发送到重放')
  }
  return {
    ...synthetic,
    id: newRepeaterEntryId(),
    sourceRequestId: source.id,
    statusCode: 0,
    hasResponse: false,
    responseHeaders: undefined,
    responseBody: '',
    responseBodyBase64: undefined,
    responseLength: 0,
    duration: 0,
    responseTime: undefined,
    isModified: true,
    manualPipeline: {
      encryptGraphId,
      ...(binding.encryptGraphName ? { encryptGraphName: binding.encryptGraphName } : {}),
      ...(binding.decryptGraphId ? { decryptGraphId: binding.decryptGraphId } : {}),
      ...(binding.decryptGraphName ? { decryptGraphName: binding.decryptGraphName } : {}),
      sourceRequestId: binding.sourceRequestId ?? source.id
    }
  }
}
