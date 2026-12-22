import { computed, ref } from 'vue'
import type {
  WebSocketMessage,
  WsSession,
  WsStats
} from '@/services/api'
import { mapWsFrame, mapWsSession, mapWsStats } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { frameMatchesFilters, mergeFrameRows } from '@/components/websocket/wsFeed'
import {
  WS_FRAME_SORT_FIELDS,
  WS_FRAME_SORT_STORAGE_KEY,
  isValidFrameSortField,
  readWsSort,
  writeWsSort,
  type WsSortOrder
} from '@/components/websocket/wsSort'

const MAX_CACHED_SESSIONS = 500
const FRAME_BATCH_DELAY_MS = 50

const sessions = ref<WsSession[]>([])
const sessionsLoading = ref(false)
const selectedSessionId = ref<number | null>(null)
const frames = ref<WebSocketMessage[]>([])
const frameTotal = ref(0)
const framePage = ref(0)
const framePageSize = ref(100)
const frameDirection = ref('')
const frameFrameType = ref('')
const initialFrameSort = readWsSort(WS_FRAME_SORT_STORAGE_KEY, WS_FRAME_SORT_FIELDS)
const frameSort = ref(initialFrameSort.field)
const frameSortOrder = ref<WsSortOrder>(initialFrameSort.order)
const frameLoading = ref(false)
const selectedMessage = ref<WebSocketMessage | null>(null)

const stats = ref<WsStats>({
  totalFrames: 0,
  c2sFrames: 0,
  s2cFrames: 0,
  openSessions: 0,
  totalSessions: 0
})

let initialized = false
let batchTimer: ReturnType<typeof setTimeout> | null = null
let pendingFrames: WebSocketMessage[] = []
let loadToken = 0

const totalFrameCount = computed(() => stats.value.totalFrames)
const openSessionCount = computed(() => stats.value.openSessions)
const selectedSession = computed<WsSession | null>(() =>
  sessions.value.find((session) => session.id === selectedSessionId.value) ?? null
)

function upsertSession(session: WsSession): void {
  const index = sessions.value.findIndex((item) => item.id === session.id)
  if (index >= 0) {
    sessions.value[index] = session
  } else {
    sessions.value = [session, ...sessions.value].slice(0, MAX_CACHED_SESSIONS)
  }
}

function patchSession(id: number, patch: Partial<WsSession>): void {
  const index = sessions.value.findIndex((item) => item.id === id)
  if (index >= 0) {
    sessions.value[index] = { ...sessions.value[index], ...patch }
  }
}

function clearPendingFrames(): void {
  pendingFrames = []
  if (batchTimer !== null) {
    clearTimeout(batchTimer)
    batchTimer = null
  }
}

function resetFrameState(): void {
  frames.value = []
  frameTotal.value = 0
  framePage.value = 0
  frameLoading.value = false
  selectedMessage.value = null
  clearPendingFrames()
  loadToken += 1
}

function flushFrameBatch(): void {
  batchTimer = null
  const batch = pendingFrames
  pendingFrames = []
  if (batch.length === 0 || framePage.value !== 0) return
  frames.value = mergeFrameRows(frames.value, batch, framePageSize.value)
}

function handleFrameEvent(payload: any): void {
  const frame = mapWsFrame(payload)
  if (frame.id <= 0) return
  stats.value = {
    ...stats.value,
    totalFrames: stats.value.totalFrames + 1,
    c2sFrames: stats.value.c2sFrames + (frame.direction === 'outgoing' ? 1 : 0),
    s2cFrames: stats.value.s2cFrames + (frame.direction === 'incoming' ? 1 : 0)
  }
  const session = sessions.value.find((item) => item.id === frame.sessionId)
  if (session) {
    const counter = frame.direction === 'outgoing' ? 'frameCountC2s' : 'frameCountS2c'
    patchSession(session.id, { [counter]: session[counter] + 1 })
  }
  if (frame.sessionId !== selectedSessionId.value) return
  if (!frameMatchesFilters(frame, frameDirection.value, frameFrameType.value)) return
  // 自定义排序下不向首页前插（避免破坏全局排序），刷新/切页时重新按排序加载
  if (frameSort.value) return
  const known = frames.value.some((row) => row.id === frame.id) ||
    pendingFrames.some((row) => row.id === frame.id)
  if (known) return
  frameTotal.value += 1
  if (framePage.value !== 0) return
  pendingFrames.push(frame)
  if (frameLoading.value) return
  if (batchTimer === null) {
    batchTimer = setTimeout(flushFrameBatch, FRAME_BATCH_DELAY_MS)
  }
}

async function loadFrames(): Promise<void> {
  const sessionId = selectedSessionId.value
  if (sessionId === null) {
    resetFrameState()
    return
  }
  const token = ++loadToken
  frameLoading.value = true
  if (batchTimer !== null) {
    clearTimeout(batchTimer)
    batchTimer = null
  }
  try {
    const page = await ipcApiService.getWebsocketFrameFeed({
      direction: frameDirection.value || undefined,
      frameType: frameFrameType.value || undefined,
      sessionId,
      sort: frameSort.value || undefined,
      order: frameSort.value ? (frameSortOrder.value ?? 'desc') : undefined,
      limit: framePageSize.value,
      offset: framePage.value * framePageSize.value
    })
    if (token !== loadToken) return
    frameLoading.value = false
    frames.value = page.rows
    frameTotal.value = page.total
    if (framePage.value === 0 && pendingFrames.length > 0) {
      const batch = pendingFrames
      pendingFrames = []
      const known = new Set(frames.value.map((row) => row.id))
      const fresh = batch.filter((frame) => !known.has(frame.id))
      frames.value = mergeFrameRows(frames.value, batch, framePageSize.value)
      frameTotal.value = page.total + fresh.length
    }
  } catch (error) {
    console.error('加载 WebSocket 帧列表失败:', error)
    if (token === loadToken) {
      frameLoading.value = false
      frames.value = []
      frameTotal.value = 0
      clearPendingFrames()
    }
  }
}

async function selectSession(id: number | null): Promise<void> {
  if (id === selectedSessionId.value) return
  selectedSessionId.value = id
  resetFrameState()
  if (id === null) return
  await loadFrames()
}

async function setFrameFilters(patch: {
  direction?: string
  frameType?: string
}): Promise<void> {
  if (patch.direction !== undefined) frameDirection.value = patch.direction
  if (patch.frameType !== undefined) frameFrameType.value = patch.frameType
  framePage.value = 0
  clearPendingFrames()
  await loadFrames()
}

async function setFramePage(page: number): Promise<void> {
  const maxPage = Math.max(0, Math.ceil(frameTotal.value / framePageSize.value) - 1)
  framePage.value = Math.min(Math.max(0, page), maxPage)
  clearPendingFrames()
  await loadFrames()
}

async function setFramePageSize(size: number): Promise<void> {
  framePageSize.value = size
  framePage.value = 0
  clearPendingFrames()
  await loadFrames()
}

async function setFrameSort(field: string, order: WsSortOrder): Promise<void> {
  if (field && !isValidFrameSortField(field)) return
  const activeField = order ? field : ''
  frameSort.value = activeField
  frameSortOrder.value = order
  writeWsSort(WS_FRAME_SORT_STORAGE_KEY, { field: activeField, order })
  framePage.value = 0
  clearPendingFrames()
  await loadFrames()
}

async function selectMessage(message: WebSocketMessage): Promise<void> {
  if (message.sessionId !== selectedSessionId.value) return
  selectedMessage.value = message
  const needsDetail =
    (message.type === 'text' && message.text === undefined) ||
    (message.type !== 'text' && message.dataBase64 === undefined)
  if (!needsDetail) return
  try {
    const detail = await ipcApiService.getWebsocketFrame(message.id)
    if (
      detail &&
      selectedMessage.value?.id === message.id &&
      selectedSessionId.value === message.sessionId
    ) {
      selectedMessage.value = { ...message, ...detail }
      const index = frames.value.findIndex((frame) => frame.id === message.id)
      if (index >= 0) {
        frames.value[index] = { ...frames.value[index], ...detail }
      }
    }
  } catch (error) {
    console.error('加载 WebSocket 帧详情失败:', error)
  }
}

async function refreshSessions(): Promise<void> {
  sessionsLoading.value = true
  try {
    const rows = await ipcApiService.getWebsocketSessions(MAX_CACHED_SESSIONS, 0)
    sessions.value = rows
    const nextStats = await ipcApiService.getWebsocketStats()
    stats.value = mapWsStats(nextStats)
  } catch (error) {
    console.error('加载 WebSocket 会话失败:', error)
  } finally {
    sessionsLoading.value = false
  }
}

async function refresh(): Promise<void> {
  await refreshSessions()
  const exists = selectedSessionId.value !== null &&
    sessions.value.some((session) => session.id === selectedSessionId.value)
  if (exists) {
    await loadFrames()
  } else if (sessions.value.length > 0) {
    await selectSession(sessions.value[0].id)
  } else if (selectedSessionId.value !== null) {
    selectedSessionId.value = null
    resetFrameState()
  } else {
    resetFrameState()
  }
}

async function clearHistory(): Promise<void> {
  await ipcApiService.clearWebsocketHistory()
  sessions.value = []
  selectedSessionId.value = null
  resetFrameState()
  const nextStats = await ipcApiService.getWebsocketStats().catch(() => null)
  if (nextStats) stats.value = mapWsStats(nextStats)
}

function init(): void {
  if (initialized) return
  initialized = true

  ipcApiService.onWebsocketSessionCaptured((payload) => {
    const session = mapWsSession(payload)
    const isNew = !sessions.value.some((item) => item.id === session.id)
    upsertSession(session)
    if (isNew) {
      stats.value = {
        ...stats.value,
        totalSessions: stats.value.totalSessions + 1,
        openSessions: stats.value.openSessions + 1
      }
      if (selectedSessionId.value === null) {
        void selectSession(session.id)
      }
    }
  })
  ipcApiService.onWebsocketFrameCaptured(handleFrameEvent)
  ipcApiService.onWebsocketSessionClosed((payload) => {
    const id = Number(payload?.id ?? 0)
    patchSession(id, {
      status: payload?.status === 'error' ? 'error' : 'closed',
      closeCode: payload?.closeCode != null ? Number(payload.closeCode) : undefined,
      closeReason: payload?.closeReason != null ? String(payload.closeReason) : undefined,
      endedAt: payload?.endedAt != null ? String(payload.endedAt) : undefined
    })
    if (stats.value.openSessions > 0) {
      stats.value = { ...stats.value, openSessions: stats.value.openSessions - 1 }
    }
  })

  void refresh()
}

export const wsStore = {
  sessions,
  sessionsLoading,
  selectedSessionId,
  selectedSession,
  frames,
  frameTotal,
  framePage,
  framePageSize,
  frameDirection,
  frameFrameType,
  frameSort,
  frameSortOrder,
  frameLoading,
  selectedMessage,
  stats,
  totalFrameCount,
  openSessionCount,
  init,
  refresh,
  refreshSessions,
  loadFrames,
  selectSession,
  setFrameFilters,
  setFramePage,
  setFramePageSize,
  setFrameSort,
  selectMessage,
  clearHistory
}
