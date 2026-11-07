export type LogLevel = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'TRACE'

export const LOG_LEVELS: LogLevel[] = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE']

export const DEFAULT_LOG_TIME_FORMAT = '%Y-%m-%d %H:%M:%S.%.5f'

export type LogRotation = 'none' | 'daily' | 'hourly'

export interface LogEntry {
  id: number
  tsMs: number
  time: string
  level: LogLevel | string
  target: string
  message: string
}

export interface LogSettings {
  fileEnabled: boolean
  fileDir: string
  filePrefix: string
  fileDateFormat: string
  fileRotation: LogRotation
  timeFormat: string
  dbLimit: number
}

export interface LogRecordingStatus {
  recording: boolean
  startedAtMs: number | null
  durationMinutes: number | null
  remainingMs: number | null
  dropped: number
  lastLogId: number
}

export interface LogQueryParams {
  afterId?: number
  limit?: number
  levels?: string[]
  fromMs?: number | null
  toMs?: number | null
  query?: string
  caseSensitive?: boolean
  useRegex?: boolean
}

export interface LogPage {
  logs: LogEntry[]
  lastId: number
  hasMore: boolean
  truncated: boolean
}

export const DEFAULT_LOG_SETTINGS: LogSettings = {
  fileEnabled: false,
  fileDir: '',
  filePrefix: 'dingdong',
  fileDateFormat: '%Y-%m-%d',
  fileRotation: 'daily',
  timeFormat: DEFAULT_LOG_TIME_FORMAT,
  dbLimit: 640_000
}

export function mapLogEntry(raw: any): LogEntry {
  const entry = raw ?? {}
  return {
    id: Number(entry.id ?? 0),
    tsMs: Number(entry.tsMs ?? 0),
    time: String(entry.time ?? ''),
    level: String(entry.level ?? 'INFO'),
    target: String(entry.target ?? ''),
    message: String(entry.message ?? '')
  }
}

export function mapLogPage(raw: any): LogPage {
  const page = raw ?? {}
  const logs = Array.isArray(page.logs) ? page.logs.map(mapLogEntry) : []
  return {
    logs,
    lastId: Number(page.lastId ?? (logs.length ? logs[logs.length - 1].id : 0)),
    hasMore: Boolean(page.hasMore),
    truncated: Boolean(page.truncated)
  }
}

export function mapLogSettings(raw: any): LogSettings {
  const value = raw ?? {}
  const rotation = String(value.fileRotation ?? 'daily')
  return {
    fileEnabled: Boolean(value.fileEnabled),
    fileDir: String(value.fileDir ?? ''),
    filePrefix: String(value.filePrefix ?? 'dingdong'),
    fileDateFormat: String(value.fileDateFormat ?? '%Y-%m-%d'),
    fileRotation: (rotation === 'none' || rotation === 'hourly' ? rotation : 'daily') as LogRotation,
    timeFormat: String(value.timeFormat ?? DEFAULT_LOG_TIME_FORMAT),
    dbLimit: Number(value.dbLimit ?? 640_000)
  }
}

export function mapLogRecordingStatus(raw: any): LogRecordingStatus {
  const value = raw ?? {}
  return {
    recording: Boolean(value.recording),
    startedAtMs: value.startedAtMs == null ? null : Number(value.startedAtMs),
    durationMinutes: value.durationMinutes == null ? null : Number(value.durationMinutes),
    remainingMs: value.remainingMs == null ? null : Number(value.remainingMs),
    dropped: Number(value.dropped ?? 0),
    lastLogId: Number(value.lastLogId ?? 0)
  }
}
