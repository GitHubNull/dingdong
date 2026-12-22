export type WsFrameDirection = 'incoming' | 'outgoing'
export type WsFrameType = 'text' | 'binary' | 'ping' | 'pong' | 'close'
export type WsSessionStatus = 'open' | 'closed' | 'error'

export interface WebSocketMessage {
  id: number
  sessionId: number
  direction: WsFrameDirection
  type: WsFrameType
  size: number
  timestamp: string
  url?: string
  isIntercepted: boolean
  isModified: boolean
  isDropped: boolean
  truncated: boolean
  preview?: string
  text?: string
  dataBase64?: string
}

export interface WsSession {
  id: number
  requestId?: number
  url: string
  host: string
  path: string
  isTls: boolean
  listenPort?: number
  status: WsSessionStatus
  closeCode?: number
  closeReason?: string
  frameCountC2s: number
  frameCountS2c: number
  startedAt: string
  endedAt?: string
}

export interface WsStats {
  totalFrames: number
  c2sFrames: number
  s2cFrames: number
  openSessions: number
  totalSessions: number
}

const FRAME_TYPES: WsFrameType[] = ['text', 'binary', 'ping', 'pong', 'close']

function mapDirection(direction: unknown): WsFrameDirection {
  return direction === 'c2s' ? 'outgoing' : 'incoming'
}

function mapFrameType(frameType: unknown): WsFrameType {
  return FRAME_TYPES.includes(frameType as WsFrameType)
    ? (frameType as WsFrameType)
    : 'binary'
}

export function mapWsSession(dto: any): WsSession {
  return {
    id: Number(dto?.id ?? 0),
    requestId: dto?.requestId != null ? Number(dto.requestId) : undefined,
    url: String(dto?.url ?? ''),
    host: String(dto?.host ?? ''),
    path: String(dto?.path ?? ''),
    isTls: Boolean(dto?.isTls),
    listenPort: dto?.listenPort != null ? Number(dto.listenPort) : undefined,
    status: (['open', 'closed', 'error'].includes(dto?.status)
      ? dto.status
      : 'closed') as WsSessionStatus,
    closeCode: dto?.closeCode != null ? Number(dto.closeCode) : undefined,
    closeReason: dto?.closeReason != null ? String(dto.closeReason) : undefined,
    frameCountC2s: Number(dto?.frameCountC2s ?? 0),
    frameCountS2c: Number(dto?.frameCountS2c ?? 0),
    startedAt: String(dto?.startedAt ?? ''),
    endedAt: dto?.endedAt != null ? String(dto.endedAt) : undefined
  }
}

export function mapWsFrame(dto: any): WebSocketMessage {
  return {
    id: Number(dto?.id ?? 0),
    sessionId: Number(dto?.sessionId ?? 0),
    direction: mapDirection(dto?.direction),
    type: mapFrameType(dto?.frameType ?? dto?.type),
    size: Number(dto?.size ?? 0),
    timestamp: String(dto?.timestamp ?? ''),
    url: dto?.url != null ? String(dto.url) : undefined,
    isIntercepted: Boolean(dto?.isIntercepted),
    isModified: Boolean(dto?.isModified),
    isDropped: Boolean(dto?.isDropped),
    truncated: Boolean(dto?.truncated),
    preview: dto?.preview != null ? String(dto.preview) : undefined
  }
}

export function mapWsFrameDetail(dto: any): WebSocketMessage {
  const base = mapWsFrame(dto)
  return {
    ...base,
    text: dto?.text != null ? String(dto.text) : undefined,
    dataBase64: dto?.payloadBase64 != null ? String(dto.payloadBase64) : undefined
  }
}

export interface WsFrameFeedRow extends WebSocketMessage {
  url: string
  host: string
  isTls: boolean
  listenPort?: number
}

export interface WsFrameFeedPage {
  rows: WsFrameFeedRow[]
  total: number
}

export interface WsFrameFeedQuery {
  direction?: string
  frameType?: string
  sessionId?: number | null
  search?: string
  sort?: string
  order?: string
  limit?: number
  offset?: number
}

export function mapWsFrameFeedRow(dto: any): WsFrameFeedRow {
  return {
    ...mapWsFrame(dto),
    url: String(dto?.url ?? ''),
    host: String(dto?.host ?? ''),
    isTls: Boolean(dto?.isTls),
    listenPort: dto?.listenPort != null ? Number(dto.listenPort) : undefined
  }
}

export function mapWsFrameFeedPage(dto: any): WsFrameFeedPage {
  const rows = Array.isArray(dto?.rows) ? dto.rows.map(mapWsFrameFeedRow) : []
  return { rows, total: Number(dto?.total ?? rows.length) }
}

export function mapWsStats(dto: any): WsStats {
  return {
    totalFrames: Number(dto?.totalFrames ?? 0),
    c2sFrames: Number(dto?.c2sFrames ?? 0),
    s2cFrames: Number(dto?.s2cFrames ?? 0),
    openSessions: Number(dto?.openSessions ?? 0),
    totalSessions: Number(dto?.totalSessions ?? 0)
  }
}
