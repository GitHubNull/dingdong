/** 手动流水线绑定：发送前按 encryptGraphId 对应手动图严格加密；名称仅作展示快照。 */
export interface ManualPipelineBinding {
  encryptGraphId: string
  encryptGraphName?: string
  decryptGraphId?: string
  decryptGraphName?: string
  sourceRequestId?: number | string
}

export interface RequestItem {
  id: number | string
  sequence_number?: number
  dataSequence: number
  method: string
  host: string
  targetPort: number
  url: string
  path?: string
  statusCode: number
  dateTime: Date
  responseLength: number
  contentType: string
  hasParams: boolean
  hasBodyParams: boolean
  hasResponse: boolean
  isModified: boolean
  isTLS: boolean
  fileExtension?: string
  userAgent?: string
  ipAddress?: string
  note?: string
  startTime?: Date
  endTime?: Date
  pageTitle?: string
  referrer?: string
  listenPort?: number
  colorMark?: string
  timestamp: Date
  duration: number
  responseTime?: number
  body?: string | object
  headers?: Record<string, string>
  responseHeaders?: Record<string, string>
  requestBody?: string
  responseBody?: string
  requestBodyBase64?: string
  responseBodyBase64?: string
  decodedRequestBodyBase64?: string
  decodedResponseBodyBase64?: string
  decodedBy?: string[]
  bodyDecoded?: boolean
  editedByHex?: boolean
  color?: string
  requestSize?: number
  responseSize?: number
  marked?: boolean
  comment?: string
  intercepted?: boolean
  notes?: string
  source?: string
  loggerCaptured?: boolean
  /** 发送到重放时保留的原始后端请求 id（条目 id 已换发为前端唯一 id）。 */
  sourceRequestId?: number | string
  /** 手动流水线绑定（绑定重放条目携带；发送时由后端严格按图加密）。 */
  manualPipeline?: ManualPipelineBinding
}

export interface ModifiedRequest {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string
}

export interface ModifiedResponse {
  statusCode?: number
  headers?: Record<string, string>
  body?: string
}

export interface InterceptedRequestRaw {
  id: string
  timestamp: string
  method: string
  url: string
  headers: Record<string, string>
  body: string
  is_modified: boolean
  kind?: 'http' | 'websocket' | 'response'
  intercepted?: boolean
  modified_request?: ModifiedRequest
  modified_response?: ModifiedResponse
  bodyDecoded?: boolean
  decodedBodyBase64?: string
  decodedBy?: string[]
  statusCode?: number
  responseStatus?: string
  responseHeaders?: Record<string, string>
  responseBody?: string
  responseContentType?: string
  responseLength?: number
}

export interface InterceptAction {
  action: string
  modified_request?: ModifiedRequest
  modified_response?: ModifiedResponse
}

export interface ProxyListenerConfig {
  host: string
  port: number
}

export interface ProxyListenerStatus {
  host: string
  port: number
  running: boolean
}

export interface ProxyStatus {
  running: boolean
  port: number
  captureCount: number
  startTime?: string | null
  listeners: ProxyListenerStatus[]
}

export interface FileFilter {
  name: string
  extensions: string[]
}

export interface SystemStats {
  memoryUsage: string
  runtime: string
  captureCount: number
}

export interface Statistics {
  totalRequests: number
  successRate: number
  avgResponseTime: number
  totalBytes: number
  memoryUsage: string | number
}

export interface ScopeRule {
  id: string
  enabled: boolean
  prefix: string
  includeSubdomains: boolean
  protocol: string
  hostOrIpRange: string
  port: string
  file: string
}

export interface ScopeConfig {
  version: number
  advancedControl: boolean
  includes: ScopeRule[]
  excludes: ScopeRule[]
}

export interface AdvancedSearchFields {
  url: boolean
  requestHeaders: boolean
  responseHeaders: boolean
  requestBody: boolean
  responseBody: boolean
  note: boolean
}

export interface AdvancedSearchConfig {
  term: string
  regex: boolean
  caseSensitive: boolean
  wholeWord: boolean
  negative: boolean
  fields: AdvancedSearchFields
}

export interface MatchFilterPayload {
  enabled: boolean
  mode: string
  simple: string
  yaml: string
}

export interface FilterMatchIssue {
  line?: number | null
  message: string
}

export interface FilterMatchValidation {
  ruleCount: number
  errors: FilterMatchIssue[]
}

export interface RequestFilterOperationConfig {
  advancedSearch: AdvancedSearchConfig
  inScopeOnly: boolean
  match: MatchFilterPayload
  script: { enabled: boolean; source: string }
}

export interface FilterStats {
  total: number
  matched: number
  failed: number
  durationMs: number
}

export interface FilterResult {
  operationId: string
  matchedIds: string[]
  failedIds: string[]
  warnings: string[]
  scopeRevision: number
  stats: FilterStats
}

export interface FilterScript {
  id: string
  name: string
  source: string
  updatedAt: string
  enabled: boolean
}

/** 后端文本长图渲染请求（与 Rust TextShotRequest 字段对齐） */
export interface TextShotTokenRange {
  /** 高亮区间起点（JS UTF-16 下标） */
  from: number
  to: number
  /** 调色板索引（与后端 TOKEN_COLORS 同序） */
  c: number
}

export interface TextShotRenderRequest {
  text: string
  width: number
  fontSize: number
  lineHeight: number
  showLineNumbers: boolean
  softWrap: boolean
  showEol: boolean
  tokens: TextShotTokenRange[]
}
