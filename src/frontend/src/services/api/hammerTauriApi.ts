import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import type {
  HammerFinishedPayload,
  HammerIssuePayload,
  HammerLogPayload,
  HammerProgressPayload,
  HammerStartParams,
  HammerStatusPayload,
  HammerTemplate
} from './hammerTypes'

type HammerEventCallback = (data: any) => void

/**
 * 并发测试特性 API（仿 intruderTauriApi 先例独立成文件）。
 * hammer:* 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class HammerTauriApiService {
  private eventListeners: Map<string, HammerEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const bindings: Array<[string, string]> = [
          ['hammer:statusChanged', 'hammerStatusChanged'],
          ['hammer:progress', 'hammerProgress'],
          ['hammer:log', 'hammerLog'],
          ['hammer:issue', 'hammerIssue'],
          ['hammer:finished', 'hammerFinished']
        ]
        for (const [event, key] of bindings) {
          const unlisten = await listen(event, (payload) => this.emitEvent(key, payload.payload))
          this.unlisteners.push(unlisten)
        }
      } catch (error) {
        console.warn('Failed to listen for hammer events:', error)
      }
    })()
    return this.initializePromise
  }

  async listTemplates(): Promise<HammerTemplate[]> {
    return invoke<HammerTemplate[]>('list_hammer_templates')
  }

  async validateScript(scriptText: string): Promise<void> {
    await invoke('validate_hammer_script', { scriptText })
  }

  async start(params: HammerStartParams): Promise<void> {
    await invoke('start_hammer', { params })
  }

  async stop(): Promise<void> {
    await invoke('stop_hammer')
  }

  async status(): Promise<HammerStatusPayload> {
    return invoke<HammerStatusPayload>('hammer_status')
  }

  onStatusChanged(callback: (data: HammerStatusPayload) => void): void {
    this.addEventListener('hammerStatusChanged', callback)
  }

  onProgress(callback: (data: HammerProgressPayload) => void): void {
    this.addEventListener('hammerProgress', callback)
  }

  onLog(callback: (data: HammerLogPayload) => void): void {
    this.addEventListener('hammerLog', callback)
  }

  onIssue(callback: (data: HammerIssuePayload) => void): void {
    this.addEventListener('hammerIssue', callback)
  }

  onFinished(callback: (data: HammerFinishedPayload) => void): void {
    this.addEventListener('hammerFinished', callback)
  }

  private addEventListener(event: string, callback: HammerEventCallback): void {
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

export const hammerTauriApi = new HammerTauriApiService()
