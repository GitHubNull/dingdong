/**
 * 入侵器（Intruder）IPC 契约类型。
 * 与 frontend/src-tauri/src/dto/intruder.rs 保持镜像（camelCase 对齐 serde rename_all）。
 */

export type AttackType = 'sniper' | 'batteringRam' | 'pitchfork' | 'clusterBomb'

export type PositionField =
  | 'raw'
  | 'method'
  | 'url'
  | 'body'
  | `header:${string}`

/** 位置 = 结构化字段内的相对偏移（字符/字节偏移，后端按从后往前顺序 splice） */
export interface IntruderPosition {
  field: PositionField
  start: number
  end: number
}

export type PayloadKind =
  | 'simpleList'
  | 'numbers'
  | 'dates'
  | 'bruteForcer'
  | 'nullPayloads'
  | 'caseModification'
  | 'characterSubstitution'

export type CaseModificationMode = 'lower' | 'upper' | 'properName' | 'alternateCase'

export interface SimpleListConfig {
  items: string[]
}

export interface NumbersConfig {
  from: number
  to: number
  step: number
  format: 'decimal' | 'hex'
}

export interface DatesConfig {
  from: string
  to: string
  stepAmount: number
  stepUnit: 'minutes' | 'hours' | 'days'
  format: string
}

export interface BruteForcerConfig {
  charset: string
  minLength: number
  maxLength: number
}

export interface NullPayloadsConfig {
  count: number
}

export interface CaseModificationConfig {
  items: string[]
  mode: CaseModificationMode
}

export interface CharacterSubstitutionConfig {
  items: string[]
  pairs: Array<[string, string]>
}

export type ProcessingRuleType =
  | 'prefix'
  | 'suffix'
  | 'replace'
  | 'urlencode'
  | 'base64encode'
  | 'base64decode'

export interface ProcessingRule {
  type: ProcessingRuleType
  args: string[]
  enabled?: boolean
}

export interface PayloadSetConfig {
  kind: PayloadKind
  config: Record<string, unknown>
  processing: ProcessingRule[]
  /** Payload encoding：对这些字符做百分号编码（undefined=不额外编码） */
  urlEncodeChars?: string
}

export type DelayMode = 'fixed' | 'random' | 'increment'

export interface ResourcePool {
  name?: string
  concurrency: number
  delayMs: number
  delayMode?: DelayMode
  incrementStepMs?: number
  autoThrottle?: boolean
  throttleStatuses?: number[]
}

export interface GrepExtractRule {
  name: string
  regex: string
  group: number
}

export type MatchKind = 'simpleString' | 'regex'

export interface GrepConfig {
  match: string[]
  extract: GrepExtractRule[]
  matchType?: MatchKind
  caseSensitive?: boolean
  excludeHttpHeaders?: boolean
  maxCaptureLength?: number
}

/** Burp 默认 URL-encode 字符集 */
export const DEFAULT_URL_ENCODE_CHARS = "/\\.=<>?&+%${}'|\"#"

export interface RequestHeadersConfig {
  updateContentLength: boolean
  setConnection: boolean
}

export interface ErrorHandlingConfig {
  retries: number
  retryPauseMs: number
}

export interface AttackResultsConfig {
  storeRequests: boolean
  storeResponses: boolean
  baseline: boolean
}

export type AutoPauseMode = 'appears' | 'missing'

export interface AutoPauseConfig {
  enabled: boolean
  mode: AutoPauseMode
  expressions: string[]
  matchType: MatchKind
  caseSensitive: boolean
}

export interface GrepPayloadsConfig {
  enabled: boolean
  caseSensitive: boolean
  excludeHttpHeaders: boolean
  /** true=匹配提交的 payload；false=按 payload encoding 字符集编码后再匹配 */
  matchPreUrlEncoded: boolean
}

export type RedirectPolicy = 'never' | 'onSite' | 'inScope' | 'always'

export interface RedirectsConfig {
  policy: RedirectPolicy
  /** 占位：v1.13 依赖请求头显式 Cookie，不自动处理重定向 Set-Cookie */
  processCookies: boolean
}

export interface HttpConfig {
  override: boolean
  reuseHttp1Connections: boolean
  preferHttp2: boolean
}

export function defaultIntruderSettings() {
  return {
    requestHeaders: {
      updateContentLength: true,
      setConnection: true,
    } satisfies RequestHeadersConfig,
    errorHandling: { retries: 3, retryPauseMs: 2000 } satisfies ErrorHandlingConfig,
    attackResults: {
      storeRequests: false,
      storeResponses: true,
      baseline: true,
    } satisfies AttackResultsConfig,
    autoPause: {
      enabled: false,
      mode: 'appears',
      expressions: [] as string[],
      matchType: 'simpleString',
      caseSensitive: false,
    } satisfies AutoPauseConfig,
    grepPayloads: {
      enabled: false,
      caseSensitive: false,
      excludeHttpHeaders: false,
      matchPreUrlEncoded: true,
    } satisfies GrepPayloadsConfig,
    redirects: { policy: 'always', processCookies: false } satisfies RedirectsConfig,
    http: {
      override: false,
      reuseHttp1Connections: true,
      preferHttp2: false,
    } satisfies HttpConfig,
  }
}

export type IntruderSettings = ReturnType<typeof defaultIntruderSettings>

export interface IntruderBaseRequest {
  method: string
  url: string
  headers: Record<string, string>
  body: string
  bodyBase64?: string
}

export interface IntruderRunConfig {
  attackId: string
  attackType: AttackType
  baseRequest: IntruderBaseRequest
  /** 干净模板文本（无 §）；存在时位置走 raw 模板字节路径 */
  templateText?: string
  positions: IntruderPosition[]
  payloadSets: PayloadSetConfig[]
  resourcePool: ResourcePool
  grep: GrepConfig
  requestHeaders: RequestHeadersConfig
  errorHandling: ErrorHandlingConfig
  attackResults: AttackResultsConfig
  autoPause: AutoPauseConfig
  grepPayloads: GrepPayloadsConfig
  redirects: RedirectsConfig
  http: HttpConfig
}

export interface IntruderResultRow {
  index: number
  payloads: string[]
  statusCode: number
  length: number
  durationMs: number
  error?: string
  matches: boolean[]
  extracts: string[]
  payloadHits?: boolean[]
  isBaseline?: boolean
  requestBase64?: string
  autoPause?: boolean
  responseHeaders: Record<string, string>
  responseBodyBase64: string
}

export interface IntruderProgressPayload {
  attackId: string
  done: number
  total: number
  results: IntruderResultRow[]
}

export interface IntruderFinishedPayload {
  attackId: string
  reason: 'completed' | 'stopped' | 'error' | 'cancelled'
  total: number
  errorCount: number
}

export const MAX_PAYLOAD_SET_SIZE = 20_000
export const MAX_ATTACK_REQUESTS = 200_000
export const MAX_RESULT_ROWS = 5_000

/** 攻击类型 → 各位置使用的 payload 集下标（sniper/batteringRam 只有集 0） */
export function variantCount(
  attackType: AttackType,
  positionCount: number,
  setSizes: number[]
): number {
  if (setSizes.length === 0 || setSizes.some((size) => size === 0)) return 0
  switch (attackType) {
    case 'sniper':
      return positionCount * setSizes[0]
    case 'batteringRam':
      return setSizes[0]
    case 'pitchfork':
      return Math.min(...setSizes)
    case 'clusterBomb':
      return setSizes.reduce((product, size) => product * size, 1)
  }
}
