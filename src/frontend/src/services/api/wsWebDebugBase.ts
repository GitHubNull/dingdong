import type { WebSocketMessage, WsFrameFeedPage, WsFrameFeedQuery, WsSession, WsStats } from './wsTypes'
import { mapWsFrame, mapWsFrameDetail, mapWsFrameFeedPage, mapWsSession, mapWsStats } from './wsTypes'
import { LogWebDebugBase } from './logWebDebugBase'

export abstract class WsWebDebugBase extends LogWebDebugBase {
  abstract wsTransport(): { invoke<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T> }

  async getWebsocketSessions(limit?: number, offset?: number): Promise<WsSession[]> {
    const rows = await this.wsTransport().invoke<any[]>('get_websocket_sessions', {
      limit: limit ?? 200,
      offset: offset ?? 0
    })
    return Array.isArray(rows) ? rows.map(mapWsSession) : []
  }

  async getWebsocketFrames(
    sessionId: number,
    direction?: string,
    frameType?: string,
    limit?: number,
    offset?: number
  ): Promise<WebSocketMessage[]> {
    const rows = await this.wsTransport().invoke<any[]>('get_websocket_frames', {
      session_id: sessionId,
      direction: direction ?? null,
      frame_type: frameType ?? null,
      limit: limit ?? 500,
      offset: offset ?? 0
    })
    return Array.isArray(rows) ? rows.map(mapWsFrame) : []
  }

  async getWebsocketFrameFeed(query: WsFrameFeedQuery): Promise<WsFrameFeedPage> {
    const page = await this.wsTransport().invoke('list_websocket_frame_feed', {
      direction: query.direction ?? null,
      frame_type: query.frameType ?? null,
      session_id: query.sessionId ?? null,
      search: query.search ?? null,
      sort: query.sort ?? null,
      order: query.order ?? null,
      limit: query.limit ?? 100,
      offset: query.offset ?? 0
    })
    return mapWsFrameFeedPage(page)
  }

  async getWebsocketFrame(id: number): Promise<WebSocketMessage | null> {
    const result = await this.wsTransport().invoke('get_websocket_frame', { id })
    return result ? mapWsFrameDetail(result) : null
  }

  async getWebsocketStats(): Promise<WsStats> {
    return mapWsStats(await this.wsTransport().invoke('get_websocket_stats', {}))
  }

  async clearWebsocketHistory(): Promise<void> {
    await this.wsTransport().invoke('clear_websocket_history', {})
  }
}
