import type { AttackType, IntruderBaseRequest, PayloadSetConfig, RequestItem, ResourcePool } from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'
import { renderTemplate } from '@/components/intruder/templateMarkers'

export interface IntruderTargetMeta {
  method: string
  host: string
  path: string
  url: string
  statusCode?: number
  timestamp?: number
  contentType?: string
}

export interface IntruderTarget {
  id: string
  requestId?: number | string
  meta: IntruderTargetMeta
  templateText: string
  attackType: AttackType
  payloadSets: PayloadSetConfig[]
  createdAt: number
}

export interface PersistedTargets {
  version: 1
  selectedTargetId: string | null
  resourcePool: ResourcePool
  targets: IntruderTarget[]
}

const DEFAULT_ATTACK_TYPE: AttackType = 'sniper'
const DEFAULT_PAYLOAD_SET: PayloadSetConfig = {
  kind: 'simpleList',
  config: { items: ['test'] },
  processing: []
}
const DEFAULT_RESOURCE_POOL: ResourcePool = {
  concurrency: 4,
  delayMs: 0,
  delayMode: 'fixed'
}
const DEFAULT_BASE: IntruderBaseRequest = {
  method: 'GET',
  url: 'https://target.example/?q=test',
  headers: { 'User-Agent': 'Dingdong-Intruder/1.0' },
  body: ''
}

export function cloneDefaultSet(): PayloadSetConfig {
  return JSON.parse(JSON.stringify(DEFAULT_PAYLOAD_SET)) as PayloadSetConfig
}

export function metaFromBase(base: IntruderBaseRequest, request?: RequestItem): IntruderTargetMeta {
  let host = request?.host ?? ''
  let path = request?.path ?? ''
  try {
    const parsed = new URL(base.url)
    host = parsed.host || host
    path = `${parsed.pathname}${parsed.search}` || path
  } catch {
    path = path || base.url
  }
  const timestamp = request?.timestamp ? new Date(request.timestamp).getTime() : undefined
  return {
    method: base.method || request?.method || 'GET',
    host,
    path,
    url: base.url,
    statusCode: request?.statusCode,
    timestamp: Number.isFinite(timestamp) ? timestamp : undefined,
    contentType: request?.contentType
  }
}

export function toBaseRequest(request: RequestItem): { base: IntruderBaseRequest; binaryBody: boolean } {
  const headers = { ...(request.headers ?? {}) }
  const hasHost = Object.keys(headers).some((name) => name.toLowerCase() === 'host')
  if (!hasHost && request.host) headers.Host = request.host
  const url = request.url
    || `${request.isTLS ? 'https' : 'http'}://${request.host}${request.path || '/'}`
  let body = request.requestBody ?? ''
  let binaryBody = false
  if (!body && request.requestBodyBase64) {
    const decoded = base64ToBytes(request.requestBodyBase64)
    if (decoded) {
      try {
        body = new TextDecoder('utf-8', { fatal: true }).decode(decoded)
      } catch {
        binaryBody = true
      }
    }
  }
  return { base: { method: request.method || 'GET', url, headers, body }, binaryBody }
}

export function targetKey(request: RequestItem): string {
  if (request.id !== undefined && request.id !== null && request.id !== '') {
    return `id:${request.id}`
  }
  return `url:${request.method}:${request.url}`
}

function createDefaultTarget(): IntruderTarget {
  return {
    id: 't-default',
    meta: metaFromBase(DEFAULT_BASE),
    templateText: renderTemplate(DEFAULT_BASE),
    attackType: DEFAULT_ATTACK_TYPE,
    payloadSets: [cloneDefaultSet()],
    createdAt: Date.now()
  }
}

export function initialState(): PersistedTargets {
  const target = createDefaultTarget()
  return {
    version: 1,
    selectedTargetId: target.id,
    resourcePool: { ...DEFAULT_RESOURCE_POOL },
    targets: [target]
  }
}
