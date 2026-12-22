import { computed, ref } from 'vue'

import { ipcApiService } from '@/services/api'
import type {
  HammerFinishedPayload,
  HammerIssuePayload,
  HammerProgressPayload,
  HammerResultRow,
  HammerTemplate
} from '@/services/api'

/**
 * 并发测试（高并发触发式安全测试）：对标 TurboHammer。
 * 配置/结果/统计/日志全部仅内存（对齐攻击模块），退出或切工程即清空。
 * 结果行 FIFO 上限 10 万行；标记行按行 id 原地补色。
 */

const ROW_CAP = 100_000
const LOG_CAP = 500

export type HammerSortKey =
  | 'id' | 'vu' | 'statusCode' | 'length' | 'durationMs' | 'requestTime' | 'responseTime' | 'note'

const running = ref(false)
const selectedTemplateId = ref('')
const filter = ref('')
const sortKey = ref<HammerSortKey>('id')
const sortDir = ref<'asc' | 'desc'>('asc')
const detailRowId = ref<number | null>(null)
const detailOpen = ref(false)
const showExtras = ref(false)
const requestText = ref('')
const scriptText = ref('')
const protocol = ref<'http' | 'https'>('http')
const port = ref<number | null>(null)
const templates = ref<HammerTemplate[]>([])
const templatesLoaded = ref(false)

const rows = ref<HammerResultRow[]>([])
const issues = ref<HammerIssuePayload[]>([])
const logs = ref<string[]>([])
const finishedStats = ref<HammerFinishedPayload | null>(null)

const total = ref(0)
const success = ref(0)
const failed = ref(0)
const sumMs = ref(0)
const maxMs = ref(0)
const minMs = ref(0)

const rowIndexById = new Map<number, number>()

const avgMs = computed(() => (total.value > 0 ? Math.round(sumMs.value / total.value) : 0))
const successRate = computed(() =>
  total.value > 0 ? Math.round((success.value / total.value) * 1000) / 10 : 0
)

let listenersRegistered = false

function ensureListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true
  ipcApiService.onHammerStatusChanged((payload) => {
    if (!payload) return
    running.value = payload.running
  })
  ipcApiService.onHammerProgress((payload: HammerProgressPayload) => {
    if (!payload || !Array.isArray(payload.rows)) return
    for (const row of payload.rows) {
      if (row.kind === 'result') {
        appendResultRow(row)
      } else {
        applyMark(row.id, row.markColor, row.markNote)
      }
    }
  })
  ipcApiService.onHammerIssue((payload) => {
    if (!payload || !payload.issueType) return
    issues.value.push(payload)
  })
  ipcApiService.onHammerLog((payload) => {
    if (!payload) return
    const line = payload.message ?? ''
    logs.value.push(line)
    if (logs.value.length > LOG_CAP) {
      logs.value.splice(0, logs.value.length - LOG_CAP)
    }
  })
  ipcApiService.onHammerFinished((payload: HammerFinishedPayload) => {
    if (!payload) return
    running.value = false
    finishedStats.value = payload
  })
}

function appendResultRow(row: HammerResultRow): void {
  rows.value.push(row)
  if (rows.value.length > ROW_CAP) {
    const overflow = rows.value.length - ROW_CAP
    rows.value.splice(0, overflow)
    rowIndexById.clear()
    rows.value.forEach((item, index) => rowIndexById.set(item.id, index))
  }
  rowIndexById.set(row.id, rows.value.length - 1)
  const first = total.value === 0
  total.value += 1
  sumMs.value += row.durationMs
  if (row.durationMs > maxMs.value) maxMs.value = row.durationMs
  if (first || row.durationMs < minMs.value) minMs.value = row.durationMs
  if (row.statusCode === 0 || row.note || row.statusCode >= 400) {
    failed.value += 1
  } else if (row.statusCode >= 200 && row.statusCode < 400) {
    success.value += 1
  }
}

function applyMark(id: number, markColor: string, markNote: string): void {
  const index = rowIndexById.get(id)
  if (index === undefined || index >= rows.value.length) return
  const row = rows.value[index]
  if (row.id !== id) {
    rowIndexById.clear()
    rows.value.forEach((item, itemIndex) => rowIndexById.set(item.id, itemIndex))
    const refreshed = rowIndexById.get(id)
    if (refreshed === undefined) return
    rows.value[refreshed] = { ...rows.value[refreshed], markColor, markNote }
    return
  }
  rows.value[index] = { ...row, markColor, markNote }
}

async function loadTemplates(): Promise<void> {
  if (templatesLoaded.value) return
  templates.value = await ipcApiService.listHammerTemplates()
  templatesLoaded.value = true
}

async function start(): Promise<void> {
  ensureListeners()
  await ipcApiService.startHammer({
    requestText: requestText.value,
    scriptText: scriptText.value,
    protocol: protocol.value,
    port: port.value
  })
  running.value = true
  clearResults()
}

async function stop(): Promise<void> {
  await ipcApiService.stopHammer()
}

async function refreshStatus(): Promise<void> {
  ensureListeners()
  const status = await ipcApiService.hammerStatus()
  running.value = status.running
}

function clearResults(): void {
  rows.value = []
  issues.value = []
  finishedStats.value = null
  rowIndexById.clear()
  detailRowId.value = null
  detailOpen.value = false
  total.value = 0
  success.value = 0
  failed.value = 0
  sumMs.value = 0
  maxMs.value = 0
  minMs.value = 0
}

/** 「发送到并发测试」入口：载入请求报文（调用方负责切模块）。 */
function loadRequest(request: string): void {
  requestText.value = request
}

export const hammerStore = {
  running,
  selectedTemplateId,
  filter,
  sortKey,
  sortDir,
  detailRowId,
  detailOpen,
  showExtras,
  requestText,
  scriptText,
  protocol,
  port,
  templates,
  rows,
  issues,
  logs,
  finishedStats,
  total,
  success,
  failed,
  avgMs,
  maxMs,
  minMs,
  successRate,
  ensureListeners,
  loadTemplates,
  start,
  stop,
  refreshStatus,
  clearResults,
  loadRequest
}
