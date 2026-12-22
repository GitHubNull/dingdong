import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import {
  mapWsFrame,
  mapWsFrameDetail,
  mapWsFrameFeedPage,
  mapWsSession,
  mapWsStats,
  type WebSocketMessage,
  type WsFrameFeedPage,
  type WsFrameFeedQuery,
  type WsSession,
  type WsStats
} from './wsTypes'

type WsEventCallback = (data: any) => void

const WS_EVENT_NAMES = [
  'websocket:sessionCaptured',
  'websocket:frameCaptured',
  'websocket:sessionClosed'
] as const

/**
 * WebSocket 抓包特性 API（仿 logTauriApi 先例独立成文件，避免 tauriApi.ts 超出行数上限）。
 * 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class WsTauriApiService {
  private eventListeners: Map<string, WsEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      for (const name of WS_EVENT_NAMES) {
        try {
          const unlisten = await listen(name, (event) => this.emitEvent(name, event.payload))
          this.unlisteners.push(unlisten)
        } catch (error) {
          console.warn(`Failed to listen for ${name}:`, error)
        }
      }
    })()
    return this.initializePromise
  }

  async getSessions(limit: number = 200, offset: number = 0): Promise<WsSession[]> {
    const rows = await invoke<any[]>('get_websocket_sessions', { limit, offset })
    if (!Array.isArray(rows)) return []
    return rows.map(mapWsSession)
  }

  async getFrames(
    sessionId: number,
    direction?: string,
    frameType?: string,
    limit: number = 500,
    offset: number = 0
  ): Promise<WebSocketMessage[]> {
    const rows = await invoke<any[]>('get_websocket_frames', {
      sessionId,
      direction: direction ?? null,
      frameType: frameType ?? null,
      limit,
      offset
    })
    if (!Array.isArray(rows)) return []
    return rows.map(mapWsFrame)
  }

  async getFrameFeed(query: WsFrameFeedQuery): Promise<WsFrameFeedPage> {
    const page = await invoke<any>('list_websocket_frame_feed', {
      direction: query.direction ?? null,
      frameType: query.frameType ?? null,
      sessionId: query.sessionId ?? null,
      search: query.search ?? null,
      sort: query.sort ?? null,
      order: query.order ?? null,
      limit: query.limit ?? 100,
      offset: query.offset ?? 0
    })
    return mapWsFrameFeedPage(page)
  }

  async getFrame(id: number): Promise<WebSocketMessage | null> {
    const result = await invoke<any>('get_websocket_frame', { id })
    return result ? mapWsFrameDetail(result) : null
  }

  async getStats(): Promise<WsStats> {
    return mapWsStats(await invoke('get_websocket_stats'))
  }

  async clearHistory(): Promise<void> {
    await invoke('clear_websocket_history')
  }

  onSessionCaptured(callback: WsEventCallback): void {
    this.addEventListener('websocket:sessionCaptured', callback)
  }

  onFrameCaptured(callback: WsEventCallback): void {
    this.addEventListener('websocket:frameCaptured', callback)
  }

  onSessionClosed(callback: WsEventCallback): void {
    this.addEventListener('websocket:sessionClosed', callback)
  }

  private addEventListener(event: string, callback: WsEventCallback): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)
  }

  private emitEvent(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event) || []
    for (const callback of listeners) {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    }
  }
}

export const wsTauriApi = new WsTauriApiService()
