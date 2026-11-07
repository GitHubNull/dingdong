import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import {
  mapTrafficPage,
  normalizeTrafficConfig,
  type TrafficConfig,
  type TrafficPage
} from './trafficTypes'

type TrafficEventCallback = (data: any) => void

/**
 * 流量日志特性 API（仿 wsTauriApi 先例独立成文件，避免 tauriApi.ts 超出行数上限）。
 * traffic:entryPromoted 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class TrafficTauriApiService {
  private eventListeners: Map<string, TrafficEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const unlisten = await listen('traffic:entryPromoted', (event) =>
          this.emitEvent('trafficEntryPromoted', event.payload)
        )
        this.unlisteners.push(unlisten)
      } catch (error) {
        console.warn('Failed to listen for traffic:entryPromoted:', error)
      }
    })()
    return this.initializePromise
  }

  async getConfig(): Promise<TrafficConfig> {
    return normalizeTrafficConfig(await invoke('get_traffic_config'))
  }

  async saveConfig(config: TrafficConfig): Promise<TrafficConfig> {
    return normalizeTrafficConfig(await invoke('save_traffic_config', { config }))
  }

  async setRecording(recording: boolean): Promise<TrafficConfig> {
    return normalizeTrafficConfig(await invoke('set_traffic_recording', { recording }))
  }

  async getPage(beforeId?: number | null, limit: number = 200): Promise<TrafficPage> {
    const page = await invoke('get_traffic_requests', {
      beforeId: beforeId ?? null,
      limit
    })
    return mapTrafficPage(page)
  }

  async removeEntries(ids: number[]): Promise<number> {
    return invoke<number>('remove_traffic_entries', { ids })
  }

  async clear(): Promise<number> {
    return invoke<number>('clear_traffic')
  }

  onEntryPromoted(callback: TrafficEventCallback): void {
    this.addEventListener('trafficEntryPromoted', callback)
  }

  private addEventListener(event: string, callback: TrafficEventCallback): void {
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

export const trafficTauriApi = new TrafficTauriApiService()
