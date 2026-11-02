import { computed, ref } from 'vue'
import type {
  WebSocketMessage,
  WsFrameFeedRow,
  WsSession,
  WsStats
} from '@/services/api'
import { mapWsFrame, mapWsSession, mapWsStats } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

const MAX_CACHED_SESSIONS = 500
const FRAME_BATCH_DELAY_MS = 50

const sessions = ref<WsSession[]>([])
const feedRows = ref<WsFrameFeedRow[]>([])
const feedTotal = ref(0)
const feedPage = ref(0)
const feedPageSize = ref(100)
const feedDirection = ref('')
const feedFrameType = ref('')
const feedSessionId = ref<number | null>(null)
const feedSearch = ref('')
const feedLoading = ref(false)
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
let pendingRows: WsFrameFeedRow[] = []
let loadToken = 0

const totalFrameCount = computed(() => stats.value.totalFrames)
const openSessionCount = computed(() => stats.value.openSessions)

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

function rowMatchesFeed(row: WsFrameFeedRow): boolean {
  if (feedDirection.value && (row.direction === 'outgoing' ? 'c2s' : 's2c') !== feedDirection.value) {
    return false
  }
  if (feedFrameType.value && row.type !== feedFrameType.value) return false
  if (feedSessionId.value !== null && row.sessionId !== feedSessionId.value) return false
  const search = feedSearch.value.trim()
  if (search && !row.url.includes(search) && !row.host.includes(search)) return false
  return true
}

function flushFrameBatch(): void {
  batchTimer = null
  const batch = pendingRows
  pendingRows = []
  if (batch.length === 0) return
  const known = new Set(feedRows.value.map((frame) => frame.id))
  const fresh = batch.filter((frame) => !known.has(frame.id))
  if (fresh.length === 0) return
  if (feedPage.value !== 0) return
  feedRows.value = [...fresh, ...feedRows.value]
    .sort((a, b) => b.id - a.id)
    .slice(0, feedPageSize.value)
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
  const row: WsFrameFeedRow = {
    ...frame,
    url: session?.url ?? '',
    host: session?.host ?? '',
    isTls: session?.isTls ?? false,
    listenPort: session?.listenPort
  }
  if (!rowMatchesFeed(row)) return
  feedTotal.value += 1
  if (feedPage.value !== 0) return
  pendingRows.push(row)
  if (batchTimer === null) {
    batchTimer = setTimeout(flushFrameBatch, FRAME_BATCH_DELAY_MS)
  }
}

async function loadFeed(): Promise<void> {
  const token = ++loadToken
  feedLoading.value = true
  try {
    const page = await ipcApiService.getWebsocketFrameFeed({
      direction: feedDirection.value || undefined,
      frameType: feedFrameType.value || undefined,
      sessionId: feedSessionId.value,
      search: feedSearch.value.trim() || undefined,
      limit: feedPageSize.value,
      offset: feedPage.value * feedPageSize.value
    })
    if (token !== loadToken) return
    feedRows.value = page.rows
    feedTotal.value = page.total
  } catch (error) {
    console.error('加载 WebSocket 帧列表失败:', error)
    if (token === loadToken) {
      feedRows.value = []
      feedTotal.value = 0
    }
  } finally {
    if (token === loadToken) feedLoading.value = false
  }
}

async function setFeedFilters(patch: {
  direction?: string
  frameType?: string
  sessionId?: number | null
  search?: string
}): Promise<void> {
  if (patch.direction !== undefined) feedDirection.value = patch.direction
  if (patch.frameType !== undefined) feedFrameType.value = patch.frameType
  if (patch.sessionId !== undefined) feedSessionId.value = patch.sessionId
  if (patch.search !== undefined) feedSearch.value = patch.search
  feedPage.value = 0
  await loadFeed()
}

async function setFeedPage(page: number): Promise<void> {
  const maxPage = Math.max(0, Math.ceil(feedTotal.value / feedPageSize.value) - 1)
  feedPage.value = Math.min(Math.max(0, page), maxPage)
  await loadFeed()
}

async function setFeedPageSize(size: number): Promise<void> {
  feedPageSize.value = size
  feedPage.value = 0
  await loadFeed()
}

async function selectMessage(message: WebSocketMessage): Promise<void> {
  selectedMessage.value = message
  const needsDetail =
    (message.type === 'text' && message.text === undefined) ||
    (message.type !== 'text' && message.dataBase64 === undefined)
  if (!needsDetail) return
  try {
    const detail = await ipcApiService.getWebsocketFrame(message.id)
    if (detail && selectedMessage.value?.id === message.id) {
      selectedMessage.value = { ...message, ...detail }
      const index = feedRows.value.findIndex((frame) => frame.id === message.id)
      if (index >= 0) {
        feedRows.value[index] = { ...feedRows.value[index], ...detail }
      }
    }
  } catch (error) {
    console.error('加载 WebSocket 帧详情失败:', error)
  }
}

async function refreshSessions(): Promise<void> {
  try {
    const rows = await ipcApiService.getWebsocketSessions(MAX_CACHED_SESSIONS, 0)
    sessions.value = rows
    const nextStats = await ipcApiService.getWebsocketStats()
    stats.value = mapWsStats(nextStats)
  } catch (error) {
    console.error('加载 WebSocket 会话失败:', error)
  }
}

async function refresh(): Promise<void> {
  await Promise.all([refreshSessions(), loadFeed()])
}

async function clearHistory(): Promise<void> {
  await ipcApiService.clearWebsocketHistory()
  sessions.value = []
  feedRows.value = []
  feedTotal.value = 0
  feedPage.value = 0
  selectedMessage.value = null
  pendingRows = []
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
  feedRows,
  feedTotal,
  feedPage,
  feedPageSize,
  feedDirection,
  feedFrameType,
  feedSessionId,
  feedSearch,
  feedLoading,
  selectedMessage,
  stats,
  totalFrameCount,
  openSessionCount,
  init,
  refresh,
  refreshSessions,
  loadFeed,
  setFeedFilters,
  setFeedPage,
  setFeedPageSize,
  selectMessage,
  clearHistory
}
