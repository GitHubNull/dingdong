import { listen, type UnlistenFn } from '@tauri-apps/api/event'

export interface ReplayStreamChunkPayload {
  streamId: string
  /** Base64 编码的分块正文 */
  data: string
}

export interface ReplayStreamEndPayload {
  streamId: string
  durationMs: number
  truncated: boolean
}

type ReplayEventCallback = (data: any) => void

/**
 * 流式重放事件（Burp Repeater 语义）：chunk/end 自持订阅，
 * initialize 由 TauriAdapter.connect 统一触发；调试桥不转发这两个事件。
 */
class ReplayStreamTauriApiService {
  private eventListeners: Map<string, ReplayEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const unlistenChunk = await listen('replay:streamChunk', (event) =>
          this.emitEvent('replayStreamChunk', event.payload)
        )
        const unlistenEnd = await listen('replay:streamEnd', (event) =>
          this.emitEvent('replayStreamEnd', event.payload)
        )
        this.unlisteners.push(unlistenChunk, unlistenEnd)
      } catch (error) {
        console.warn('Failed to listen for replay stream events:', error)
      }
    })()
    return this.initializePromise
  }

  onChunk(callback: (data: ReplayStreamChunkPayload) => void): void {
    this.addEventListener('replayStreamChunk', callback)
  }

  onEnd(callback: (data: ReplayStreamEndPayload) => void): void {
    this.addEventListener('replayStreamEnd', callback)
  }

  private addEventListener(event: string, callback: ReplayEventCallback): void {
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

export const replayStreamTauriApi = new ReplayStreamTauriApiService()
