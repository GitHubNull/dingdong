/** 权限测试类型定义（与后端 camelCase DTO 对齐） */

export type AuthzJudgment = 'escalated' | 'notEscalated' | 'pending' | 'error'

export type AuthzRunMode = 'horizontal' | 'vertical' | 'idReplace' | 'auto'

export type AuthzRunStatus = 'running' | 'finished' | 'cancelled' | 'error'

export interface AuthzTarget {
  id: number
  name: string
  method: string
  url: string
  contentType: string | null
  hasBaseline: boolean
  baselineStatus: number | null
  /** API 提取规则计算出的 API 标识 */
  api: string
  createdAt: string
}

/** 目标详情：含原始请求报文与基线响应（编辑器加载用） */
export interface AuthzTargetDetail extends AuthzTarget {
  headers: string
  bodyBase64: string
  baselineHeaders: string | null
  baselineBodyBase64: string | null
}

/** 跨运行扁平结果行（越权记录表）：结果行 + 目标摘要，不含报文 */
export interface AuthzResultListItem extends AuthzResultRow {
  targetId: number
  method: string
  url: string
  api: string
  createdAt: string
}

export interface AuthzTargetInput {
  id?: number
  name?: string
  method: string
  url: string
  headers?: string
  bodyBase64?: string
  contentType?: string | null
  baselineStatus?: number | null
  baselineHeaders?: string | null
  baselineBodyBase64?: string | null
}

export type AuthzRuleTarget =
  | 'statusCode'
  | 'responseHeader'
  | 'responseBody'
  | 'responseTime'
  | 'similarity'

export type AuthzRuleMethod =
  | 'regex'
  | 'contains'
  | 'notContains'
  | 'equals'
  | 'notEquals'
  | 'greaterThan'
  | 'lessThan'
  | 'numericEquals'
  | 'lengthDiff'

export interface AuthzRuleCondition {
  id?: number
  target: AuthzRuleTarget
  method: AuthzRuleMethod
  expression: string
  negate?: boolean
  operator?: 'and' | 'or'
  enabled?: boolean
  sortOrder?: number
}

export interface AuthzRule {
  id?: number
  name: string
  enabled?: boolean
  active?: boolean
  /** 同步到用户级全局 YAML（跨工程复用） */
  persistent?: boolean
  successColor?: string | null
  successNote?: string
  failureColor?: string | null
  failureNote?: string
  remark?: string
  conditions: AuthzRuleCondition[]
  createdAt?: string
}

/** 权限测试全局配置（含重放参数与自动化开关） */
export interface AuthzConfig {
  threshold: number
  realtimeMode: boolean
  requestTimeoutSecs: number
  maxConcurrent: number
  retryCount: number
  retryDelayMs: number
  replayDelayMs: number
  autoTestEnabled: boolean
  useTargetScope: boolean
}

/** Scope 条目（自动测试 URL 通配范围） */
export interface AuthzScopeEntry {
  id?: number
  name: string
  urlPattern: string
  enabled?: boolean
  description?: string
  createdAt?: string
}

/** 去重配置 */
export interface AuthzDedupConfig {
  id?: number
  strategy: 'PATH' | 'API' | 'JSON_BODY_FIELD' | 'XML_BODY_FIELD' | 'FORM_FIELD' | 'URL_PARAM'
  expression?: string
  keepPolicy?: 'FIRST' | 'LAST' | 'MIDDLE'
  priority?: number
  enabled?: boolean
  /** global = 用户级 YAML 跨工程；project = 工程 DB */
  storage?: 'global' | 'project'
  createdAt?: string
}

/** API 提取规则（id<0 表示全局 YAML 规则） */
export interface AuthzApiRule {
  id?: number
  name?: string
  source: 'URL_PATH' | 'URL_QUERY' | 'HEADER' | 'BODY'
  method: 'REGEX' | 'SUBSTR' | 'JSON_PATH' | 'XPATH'
  expression: string
  enabled?: boolean
  priority?: number
  remark?: string
  global?: boolean
  createdAt?: string
}

/** 测试信息配置（报告头部元信息） */
export interface AuthzTestInfo {
  targetName: string
  targetEntry: string
  timeRange: string
  tester: string
  reportTitle: string
  useDefaultTitle: boolean
  reportSubtitle: string
  screenshots: string[]
}

/** 自动化测试状态 */
export interface AuthzAutoState {
  enabled: boolean
  processedCount: number
}

/** YAML 导入结果 */
export interface AuthzImportResult {
  imported: number
  skipped: number
}

/** 批量建目标结果 */
export interface AuthzBatchResult {
  created: number
  skipped: number
}

/** 报告导出输出 */
export interface AuthzReportOutput {
  content: string
  suggestedName: string
  endpoints: number
  tests: number
  escalated: number
}

export interface AuthzIdPayload {
  location: 'query' | 'jsonBody' | 'form' | 'header'
  key: string
  values: string[]
}

export interface AuthzStartParams {
  targetId: number
  mode: AuthzRunMode
  sessionIds: string[]
  baselineSessionId?: string | null
  includeAnonymous: boolean
  payload?: AuthzIdPayload | null
  threshold?: number | null
  ruleId?: number | null
}

export interface AuthzRun {
  id: number
  targetId: number
  mode: string
  status: string
  params: string
  totalCount: number
  completedCount: number
  escalatedCount: number
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

export interface AuthzResultRow {
  id: number
  runId: number
  seq: number
  sessionId: string | null
  sessionName: string
  isAnonymous: boolean
  isBaseline: boolean
  payloadValue: string | null
  statusCode: number
  responseLen: number
  durationMs: number
  judgment: AuthzJudgment
  similarity: number | null
  matchedRule: string | null
  note: string
  color: string | null
  error: string | null
}

export interface AuthzResultDetail extends AuthzResultRow {
  /** 结果快照仅存 header 行，请求行由目标 method/url 还原 */
  method: string
  url: string
  requestHeaders: string
  requestBodyBase64: string
  responseHeaders: string
  responseBodyBase64: string
  bodyTruncated: boolean
  createdAt: string
}

export interface AuthzProgressPayload {
  runId: number
  completed: number
  total: number
  escalated: number
}

export interface AuthzFinishedPayload {
  runId: number
  status: string
  completed: number
  total: number
  escalated: number
}
