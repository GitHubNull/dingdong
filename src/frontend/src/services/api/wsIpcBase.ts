import type { CommunicationAdapter } from './communicationAdapter'
import type { WebSocketMessage, WsFrameFeedPage, WsFrameFeedQuery, WsSession, WsStats } from './wsTypes'
import { LogIpcApiBase } from './logIpcBase'
import { i18n } from '@/i18n'

export abstract class WsIpcApiBase extends LogIpcApiBase {
  protected abstract ipcCall<T>(operation: string, action: () => Promise<T>): Promise<T>
  protected abstract adapterOf(): CommunicationAdapter

  getWebsocketSessions(limit?: number, offset?: number): Promise<WsSession[]> {
    return this.ipcCall('websocket.sessions', () =>
      this.wsCall<WsSession[]>('getWebsocketSessions', limit, offset)
    )
  }

  getWebsocketFrames(
    sessionId: number,
    direction?: string,
    frameType?: string,
    limit?: number,
    offset?: number
  ): Promise<WebSocketMessage[]> {
    return this.ipcCall('websocket.frames', () =>
      this.wsCall<WebSocketMessage[]>(
        'getWebsocketFrames',
        sessionId,
        direction,
        frameType,
        limit,
        offset
      )
    )
  }

  getWebsocketFrameFeed(query: WsFrameFeedQuery): Promise<WsFrameFeedPage> {
    return this.ipcCall('websocket.frameFeed', () =>
      this.wsCall<WsFrameFeedPage>('getWebsocketFrameFeed', query)
    )
  }

  getWebsocketFrame(id: number): Promise<WebSocketMessage | null> {
    return this.ipcCall('websocket.frame', () => this.wsCall<WebSocketMessage | null>('getWebsocketFrame', id))
  }

  getWebsocketStats(): Promise<WsStats> {
    return this.ipcCall('websocket.stats', () => this.wsCall<WsStats>('getWebsocketStats'))
  }

  clearWebsocketHistory(): Promise<void> {
    return this.ipcCall('websocket.clear', () => this.wsCall<void>('clearWebsocketHistory'))
  }

  onWebsocketSessionCaptured(callback: (data: any) => void): void {
    this.adapterOf().on('websocketSessionCaptured', callback)
  }

  onWebsocketFrameCaptured(callback: (data: any) => void): void {
    this.adapterOf().on('websocketFrameCaptured', callback)
  }

  onWebsocketSessionClosed(callback: (data: any) => void): void {
    this.adapterOf().on('websocketSessionClosed', callback)
  }

  private wsCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noWsOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
