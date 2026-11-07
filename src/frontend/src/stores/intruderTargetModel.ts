import type { AttackType, IntruderBaseRequest, PayloadSetConfig, RequestItem, ResourcePool } from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'
import { parseTemplate, renderTemplate } from '@/components/intruder/templateMarkers'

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

export const STORAGE_KEY = 'dingdong_intruder_targets_v1'

const LEGACY_KEYS = ['dingdong_intruder_state_v2', 'dingdong_intruder_state']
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

function isAttackType(value: unknown): value is AttackType {
  return value === 'sniper' || value === 'batteringRam' || value === 'pitchfork' || value === 'clusterBomb'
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

function parseStoredTargets(raw: string | null): PersistedTargets | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedTargets>
    if (!Array.isArray(parsed.targets) || parsed.targets.length === 0) return null
    const targets: IntruderTarget[] = []
    for (const entry of parsed.targets) {
      if (!entry || typeof entry.id !== 'string' || typeof entry.templateText !== 'string') continue
      const request = parseTemplate(entry.templateText).request
      targets.push({
        id: entry.id,
        requestId: entry.requestId,
        meta: entry.meta ?? metaFromBase(request),
        templateText: entry.templateText,
        attackType: isAttackType(entry.attackType) ? entry.attackType : DEFAULT_ATTACK_TYPE,
        payloadSets: Array.isArray(entry.payloadSets) && entry.payloadSets.length
          ? entry.payloadSets
          : [cloneDefaultSet()],
        createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now()
      })
    }
    if (!targets.length) return null
    const selected = targets.some((target) => target.id === parsed.selectedTargetId)
      ? (parsed.selectedTargetId ?? null)
      : targets[0].id
    return {
      version: 1,
      selectedTargetId: selected,
      resourcePool: parsed.resourcePool ?? { ...DEFAULT_RESOURCE_POOL },
      targets
    }
  } catch {
    return null
  }
}

function migrateLegacy(): PersistedTargets | null {
  for (const key of LEGACY_KEYS) {
    let parsed: {
      attackType?: unknown
      templateText?: unknown
      payloadSets?: unknown
      resourcePool?: ResourcePool
    } | null = null
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      parsed = JSON.parse(raw)
    } catch {
      continue
    }
    if (!parsed || typeof parsed.templateText !== 'string' || !parsed.templateText) continue
    const base = parseTemplate(parsed.templateText).request
    const target: IntruderTarget = {
      id: 't-migrated',
      meta: metaFromBase(base),
      templateText: parsed.templateText,
      attackType: isAttackType(parsed.attackType) ? parsed.attackType : DEFAULT_ATTACK_TYPE,
      payloadSets: Array.isArray(parsed.payloadSets) && parsed.payloadSets.length
        ? (parsed.payloadSets as PayloadSetConfig[])
        : [cloneDefaultSet()],
      createdAt: Date.now()
    }
    return {
      version: 1,
      selectedTargetId: target.id,
      resourcePool: parsed.resourcePool ?? { ...DEFAULT_RESOURCE_POOL },
      targets: [target]
    }
  }
  return null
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
  const stored = parseStoredTargets(localStorage.getItem(STORAGE_KEY))
  if (stored) return stored
  const migrated = migrateLegacy()
  if (migrated) return migrated
  const target = createDefaultTarget()
  return {
    version: 1,
    selectedTargetId: target.id,
    resourcePool: { ...DEFAULT_RESOURCE_POOL },
    targets: [target]
  }
}
