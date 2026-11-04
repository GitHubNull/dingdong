import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import type {
  IntruderFinishedPayload,
  IntruderProgressPayload,
  IntruderRunConfig
} from './intruderTypes'

type IntruderEventCallback = (data: any) => void

/**
 * 入侵器特性 API（仿 trafficTauriApi 先例独立成文件，避免 tauriApi.ts 超出行数上限）。
 * intruder:progress / intruder:finished 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class IntruderTauriApiService {
  private eventListeners: Map<string, IntruderEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const unlistenProgress = await listen('intruder:progress', (event) =>
          this.emitEvent('intruderProgress', event.payload)
        )
        const unlistenFinished = await listen('intruder:finished', (event) =>
          this.emitEvent('intruderFinished', event.payload)
        )
        this.unlisteners.push(unlistenProgress, unlistenFinished)
      } catch (error) {
        console.warn('Failed to listen for intruder events:', error)
      }
    })()
    return this.initializePromise
  }

  async run(config: IntruderRunConfig): Promise<void> {
    await invoke('intruder_run', { config })
  }

  async pause(attackId: string): Promise<void> {
    await invoke('intruder_pause', { attackId })
  }

  async resume(attackId: string): Promise<void> {
    await invoke('intruder_resume', { attackId })
  }

  async stop(attackId: string): Promise<void> {
    await invoke('intruder_stop', { attackId })
  }

  onProgress(callback: (data: IntruderProgressPayload) => void): void {
    this.addEventListener('intruderProgress', callback)
  }

  onFinished(callback: (data: IntruderFinishedPayload) => void): void {
    this.addEventListener('intruderFinished', callback)
  }

  private addEventListener(event: string, callback: IntruderEventCallback): void {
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

export const intruderTauriApi = new IntruderTauriApiService()
