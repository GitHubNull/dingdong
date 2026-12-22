import type { WsSession, WsSessionStatus } from '@/services/api'

export type WsSortOrder = 'asc' | 'desc' | null

export interface WsSortState {
  field: string
  order: WsSortOrder
}

export const WS_SESSION_SORT_STORAGE_KEY = 'websocket.sessions.sort'
export const WS_FRAME_SORT_STORAGE_KEY = 'websocket.frames.sort'

export const WS_SESSION_SORT_FIELDS = ['id', 'url', 'status', 'frames', 'startedAt'] as const
export const WS_FRAME_SORT_FIELDS = ['id', 'direction', 'type', 'size', 'timestamp', 'flags'] as const

const EMPTY_SORT: WsSortState = { field: '', order: null }

const STATUS_RANK: Record<WsSessionStatus, number> = {
  open: 0,
  closed: 1,
  error: 2
}

export function isValidSessionSortField(field: string): boolean {
  return (WS_SESSION_SORT_FIELDS as readonly string[]).includes(field)
}

export function isValidFrameSortField(field: string): boolean {
  return (WS_FRAME_SORT_FIELDS as readonly string[]).includes(field)
}

/** 表头点击三态：升序 → 降序 → 取消（恢复默认顺序）；换列从升序开始。 */
export function nextWsSort(current: WsSortState, field: string): WsSortState {
  if (current.field !== field) return { field, order: 'asc' }
  if (current.order === 'asc') return { field, order: 'desc' }
  if (current.order === 'desc') return { ...EMPTY_SORT }
  return { field, order: 'asc' }
}

export function readWsSort(
  storageKey: string,
  allowedFields: readonly string[] = WS_SESSION_SORT_FIELDS
): WsSortState {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { ...EMPTY_SORT }
    const parsed = JSON.parse(raw) as { field?: unknown; order?: unknown }
    if (typeof parsed?.field !== 'string' || !parsed.field) return { ...EMPTY_SORT }
    if (!allowedFields.includes(parsed.field)) return { ...EMPTY_SORT }
    if (parsed.order !== 'asc' && parsed.order !== 'desc') return { ...EMPTY_SORT }
    return { field: parsed.field, order: parsed.order }
  } catch {
    return { ...EMPTY_SORT }
  }
}

export function writeWsSort(storageKey: string, state: WsSortState): void {
  try {
    if (!state.field || !state.order) {
      localStorage.removeItem(storageKey)
    } else {
      localStorage.setItem(storageKey, JSON.stringify({ field: state.field, order: state.order }))
    }
  } catch {
    // 存储不可用时忽略持久化失败
  }
}

function sessionSortValue(session: WsSession, field: string): number | string {
  switch (field) {
    case 'id':
      return session.id
    case 'url':
      return session.url
    case 'status':
      return STATUS_RANK[session.status] ?? 99
    case 'frames':
      return session.frameCountC2s + session.frameCountS2c
    case 'startedAt': {
      const value = Date.parse(session.startedAt)
      return Number.isNaN(value) ? 0 : value
    }
    default:
      return ''
  }
}

/** 会话列表排序（搜索过滤后执行；无排序时保持后端默认顺序）。 */
export function sortWsSessions(sessions: WsSession[], state: WsSortState): WsSession[] {
  if (!state.field || !state.order || !isValidSessionSortField(state.field)) return sessions
  const direction = state.order === 'asc' ? 1 : -1
  return [...sessions].sort((a, b) => {
    const aValue = sessionSortValue(a, state.field)
    const bValue = sessionSortValue(b, state.field)
    if (aValue < bValue) return -1 * direction
    if (aValue > bValue) return direction
    return 0
  })
}
