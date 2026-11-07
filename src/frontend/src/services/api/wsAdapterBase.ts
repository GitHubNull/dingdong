import { wsTauriApi } from './wsTauriApi'
import type { WebSocketMessage, WsFrameFeedPage, WsFrameFeedQuery, WsSession, WsStats } from './wsTypes'
import { LogAdapterBase } from './logAdapterBase'

export class WsAdapterBase extends LogAdapterBase {
  getWebsocketSessions(limit?: number, offset?: number): Promise<WsSession[]> {
    return wsTauriApi.getSessions(limit, offset)
  }

  getWebsocketFrames(
    sessionId: number,
    direction?: string,
    frameType?: string,
    limit?: number,
    offset?: number
  ): Promise<WebSocketMessage[]> {
    return wsTauriApi.getFrames(sessionId, direction, frameType, limit, offset)
  }

  getWebsocketFrameFeed(query: WsFrameFeedQuery): Promise<WsFrameFeedPage> {
    return wsTauriApi.getFrameFeed(query)
  }

  getWebsocketFrame(id: number): Promise<WebSocketMessage | null> {
    return wsTauriApi.getFrame(id)
  }

  getWebsocketStats(): Promise<WsStats> {
    return wsTauriApi.getStats()
  }

  clearWebsocketHistory(): Promise<void> {
    return wsTauriApi.clearHistory()
  }
}
