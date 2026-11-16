export type MockMatchType = 'equals' | 'contains' | 'regex' | 'startsWith' | 'endsWith'

export type MockResponseType = 'static' | 'script' | 'forward'

export interface MockStaticResponse {
  type: 'static'
  status: number
  headers: Record<string, string>
  bodyBase64: string
  delayMs: number
}

export interface MockScriptResponse {
  type: 'script'
  source: string
  delayMs: number
}

export interface MockForwardResponse {
  type: 'forward'
  host: string
  port: number
  useSsl: boolean
}

export type MockResponse = MockStaticResponse | MockScriptResponse | MockForwardResponse

export interface MockRule {
  id: string
  name: string
  enabled: boolean
  priority: number
  method: string
  matchType: MockMatchType
  pattern: string
  response: MockResponse
}

export interface MockConfig {
  version: number
  enabled: boolean
  scriptTimeoutMs: number
  maxRules: number
  rules: MockRule[]
}

export interface MockScriptTestRequest {
  method: string
  url: string
  headers: Record<string, string>
  bodyBase64: string
}

export interface MockScriptTestResult {
  status: number
  headers: Record<string, string>
  bodyBase64: string
  durationMs: number
  stderr: string
}

export const MOCK_MATCH_TYPES: MockMatchType[] = [
  'equals',
  'contains',
  'regex',
  'startsWith',
  'endsWith'
]

export const MOCK_DEFAULT_TIMEOUT_MS = 30_000
export const MOCK_MAX_TIMEOUT_MS = 120_000
export const MOCK_MIN_TIMEOUT_MS = 1_000
export const MOCK_DEFAULT_MAX_RULES = 1_000
export const MOCK_MAX_RULES_LIMIT = 5_000
export const MOCK_MAX_SCRIPT_BYTES = 128 * 1024
export const MOCK_MAX_RESPONSE_BODY_BYTES = 2 * 1024 * 1024
export const MOCK_MAX_DELAY_MS = 60_000

export function createStaticResponse(): MockStaticResponse {
  return {
    type: 'static',
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    bodyBase64: '',
    delayMs: 0
  }
}

export function createMockRule(partial: Partial<MockRule> = {}): MockRule {
  return {
    id: '',
    name: '',
    enabled: true,
    priority: 0,
    method: '',
    matchType: 'equals',
    pattern: '',
    response: createStaticResponse(),
    ...partial
  }
}

export function defaultMockConfig(): MockConfig {
  return {
    version: 1,
    enabled: true,
    scriptTimeoutMs: MOCK_DEFAULT_TIMEOUT_MS,
    maxRules: MOCK_DEFAULT_MAX_RULES,
    rules: []
  }
}

export function normalizeMockConfig(value: unknown): MockConfig {
  const raw = (value ?? {}) as Partial<MockConfig>
  return {
    version: raw.version ?? 1,
    enabled: raw.enabled ?? true,
    scriptTimeoutMs: raw.scriptTimeoutMs ?? MOCK_DEFAULT_TIMEOUT_MS,
    maxRules: raw.maxRules ?? MOCK_DEFAULT_MAX_RULES,
    rules: Array.isArray(raw.rules) ? raw.rules.map(normalizeRule) : []
  }
}

function normalizeRule(raw: MockRule): MockRule {
  const response = raw.response ?? createStaticResponse()
  return {
    id: raw.id ?? '',
    name: raw.name ?? '',
    enabled: raw.enabled ?? true,
    priority: raw.priority ?? 0,
    method: raw.method ?? '',
    matchType: raw.matchType ?? 'equals',
    pattern: raw.pattern ?? '',
    response: normalizeResponse(response)
  }
}

function normalizeResponse(raw: MockResponse): MockResponse {
  if (raw.type === 'script') {
    return { type: 'script', source: raw.source ?? '', delayMs: raw.delayMs ?? 0 }
  }
  if (raw.type === 'forward') {
    return {
      type: 'forward',
      host: raw.host ?? '',
      port: raw.port ?? 0,
      useSsl: raw.useSsl ?? false
    }
  }
  return {
    type: 'static',
    status: raw.status ?? 200,
    headers: raw.headers ?? {},
    bodyBase64: raw.bodyBase64 ?? '',
    delayMs: raw.delayMs ?? 0
  }
}
