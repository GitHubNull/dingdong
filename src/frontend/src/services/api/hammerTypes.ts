export interface HammerTemplate {
  id: string
  name: string
  script: string
}

export interface HammerStartParams {
  requestText: string
  scriptText: string
  protocol: 'http' | 'https'
  port?: number | null
}

export interface HammerResultRow {
  kind: 'result'
  id: number
  reqId: number
  vu: number
  iteration: number
  statusCode: number
  length: number
  durationMs: number
  requestTime: string
  responseTime: string
  note: string
  markColor: string
  markNote: string
  request: string
  response: string
}

export interface HammerMarkRow {
  kind: 'mark'
  id: number
  markColor: string
  markNote: string
}

export type HammerProgressRow = HammerResultRow | HammerMarkRow

export interface HammerProgressPayload {
  rows: HammerProgressRow[]
}

export interface HammerFinishedPayload {
  total: number
  success: number
  failed: number
  avgMs: number
  maxMs: number
  minMs: number
  durationMs: number
  rps: number
}

export interface HammerIssuePayload {
  issueType: string
  markColor: string
  markNote: string
}

export interface HammerLogPayload {
  level: string
  message: string
}

export interface HammerStatusPayload {
  running: boolean
}
