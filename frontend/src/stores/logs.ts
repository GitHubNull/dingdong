import { computed, ref } from 'vue'
import type {
  LogEntry,
  LogRecordingStatus
} from '@/services/api/logTypes'
import { ipcApiService } from '@/services/api/ipcApiService'

const POLL_INTERVAL = 500
const FETCH_LIMIT = 1000
const MAX_ENTRIES = 5000
const UI_STORAGE_KEY = 'dingdong_log_ui'
const FILTER_DEBOUNCE = 300

export interface LogViewerFilters {
  query: string
  caseSensitive: boolean
  useRegex: boolean
  levels: string[]
  fromMs: number | null
  toMs: number | null
}

const entries = ref<LogEntry[]>([])
const trimmedCount = ref(0)
const recording = ref(false)
const recordingDurationMinutes = ref<number | null>(null)
const remainingMs = ref<number | null>(null)
const dropped = ref(0)
const lastLogId = ref(0)
const hasMore = ref(false)
const truncated = ref(false)
const live = ref(true)
const loading = ref(false)
const lastError = ref<string | null>(null)

const filters = ref<LogViewerFilters>({
  query: '',
  caseSensitive: false,
  useRegex: false,
  levels: [],
  fromMs: null,
  toMs: null
})

function loadUiPrefs(): boolean {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY)
    if (!raw) return true
    const parsed = JSON.parse(raw)
    return typeof parsed.showLineNumbers === 'boolean' ? parsed.showLineNumbers : true
  } catch {
    return true
  }
}

const showLineNumbers = ref(loadUiPrefs())

function persistUiPrefs(): void {
  try {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ showLineNumbers: showLineNumbers.value }))
  } catch {
    // localStorage 不可用时忽略
  }
}

function setShowLineNumbers(value: boolean): void {
  showLineNumbers.value = value
  persistUiPrefs()
}

let initialized = false
let pollTimer: ReturnType<typeof setInterval> | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let fetching = false
let pendingTail = false

function filterParams() {
  const active = filters.value
  return {
    levels: active.levels.length ? active.levels : undefined,
    fromMs: active.fromMs,
    toMs: active.toMs,
    query: active.query.trim() ? active.query : undefined,
    caseSensitive: active.caseSensitive || undefined,
    useRegex: active.useRegex || undefined
  }
}

function applyStatus(status: LogRecordingStatus): void {
  recording.value = status.recording
  recordingDurationMinutes.value = status.durationMinutes
  remainingMs.value = status.remainingMs
  dropped.value = status.dropped
}

function appendLogs(logs: LogEntry[]): void {
  if (!logs.length) return
  const existing = entries.value
  const seen = new Set(existing.map((entry) => entry.id))
  const fresh = logs.filter((entry) => !seen.has(entry.id))
  if (!fresh.length) return
  const merged = existing.concat(fresh)
  if (merged.length > MAX_ENTRIES) {
    const excess = merged.length - MAX_ENTRIES
    merged.splice(0, excess)
    trimmedCount.value += excess
  }
  entries.value = merged
}

async function fetchPage(afterId: number): Promise<{ lastId: number; hasMore: boolean; truncated: boolean; count: number }> {
  const page = await ipcApiService.getLogs({ afterId, limit: FETCH_LIMIT, ...filterParams() })
  appendLogs(page.logs)
  return {
    lastId: page.lastId,
    hasMore: page.hasMore,
    truncated: page.truncated,
    count: page.logs.length
  }
}

async function runFetch(action: () => Promise<void>): Promise<void> {
  if (fetching) {
    pendingTail = true
    return
  }
  fetching = true
  lastError.value = null
  try {
    await action()
  } catch (error) {
    lastError.value = error instanceof Error ? error.message : String(error)
  } finally {
    fetching = false
    if (pendingTail) {
      pendingTail = false
      void runFetch(action)
    }
  }
}

async function refresh(): Promise<void> {
  await runFetch(async () => {
    trimmedCount.value = 0
    entries.value = []
    lastLogId.value = 0
    let afterId = 0
    for (let guard = 0; guard < 6; guard++) {
      const page = await fetchPage(afterId)
      lastLogId.value = Math.max(lastLogId.value, page.lastId)
      hasMore.value = page.hasMore
      truncated.value = page.truncated
      if (!page.hasMore) break
      afterId = page.lastId
    }
  })
}

async function fetchTail(): Promise<void> {
  await runFetch(async () => {
    let afterId = lastLogId.value
    for (let guard = 0; guard < 6; guard++) {
      const page = await fetchPage(afterId)
      lastLogId.value = Math.max(lastLogId.value, page.lastId)
      hasMore.value = page.hasMore
      truncated.value = truncated.value || page.truncated
      if (!page.hasMore) break
      afterId = page.lastId
    }
  })
}

async function poll(): Promise<void> {
  if (!live.value) return
  try {
    const status = await ipcApiService.getLogRecordingStatus()
    applyStatus(status)
  } catch {
    // 状态轮询失败不打断日志拉取
  }
  await fetchTail()
}

function startPolling(): void {
  if (!initialized) {
    initialized = true
    void poll()
  }
  if (pollTimer === null) {
    pollTimer = setInterval(() => {
      if (!loading.value) void poll().catch(() => undefined)
    }, POLL_INTERVAL)
  }
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function scheduleFilterRefresh(): void {
  if (debounceTimer !== null) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void refresh()
  }, FILTER_DEBOUNCE)
}

function setFilters(patch: Partial<LogViewerFilters>): void {
  filters.value = { ...filters.value, ...patch }
  scheduleFilterRefresh()
}

async function setRecording(on: boolean, durationMinutes: number | null): Promise<void> {
  const status = await ipcApiService.setLogRecording(on, durationMinutes)
  applyStatus(status)
  await refresh()
}

async function clearLogs(): Promise<void> {
  await ipcApiService.clearLogs()
  entries.value = []
  trimmedCount.value = 0
  lastLogId.value = 0
  hasMore.value = false
  truncated.value = false
  await refresh()
}

function setLive(value: boolean): void {
  live.value = value
  if (value) void poll().catch(() => undefined)
}

const recordCount = computed(() => entries.value.length)

export const logsStore = {
  entries,
  trimmedCount,
  recordCount,
  recording,
  recordingDurationMinutes,
  remainingMs,
  dropped,
  hasMore,
  truncated,
  live,
  loading,
  lastError,
  filters,
  showLineNumbers,
  buildFilterParams: filterParams,
  startPolling,
  stopPolling,
  refresh,
  setFilters,
  setRecording,
  clearLogs,
  setLive,
  setShowLineNumbers
}
