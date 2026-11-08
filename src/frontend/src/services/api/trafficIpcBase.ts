import type { TrafficConfig, TrafficPage } from './trafficTypes'
import { WsIpcApiBase } from './wsIpcBase'
import { i18n } from '@/i18n'

export abstract class TrafficIpcApiBase extends WsIpcApiBase {
  getTrafficConfig(): Promise<TrafficConfig> {
    return this.ipcCall('traffic.config', () => this.trafficCall('getTrafficConfig'))
  }

  saveTrafficConfig(config: TrafficConfig): Promise<TrafficConfig> {
    return this.ipcCall('traffic.saveConfig', () => this.trafficCall('saveTrafficConfig', config))
  }

  setTrafficRecording(recording: boolean): Promise<TrafficConfig> {
    return this.ipcCall('traffic.setRecording', () =>
      this.trafficCall('setTrafficRecording', recording)
    )
  }

  getTrafficRequests(beforeId?: number | null, limit?: number): Promise<TrafficPage> {
    return this.ipcCall('traffic.requests', () =>
      this.trafficCall('getTrafficRequests', beforeId ?? null, limit)
    )
  }

  removeTrafficEntries(ids: string[]): Promise<number> {
    return this.ipcCall('traffic.removeEntries', () => this.trafficCall('removeTrafficEntries', ids))
  }

  clearTraffic(): Promise<number> {
    return this.ipcCall('traffic.clear', () => this.trafficCall('clearTraffic'))
  }

  onTrafficEntryPromoted(callback: (data: any) => void): void {
    this.adapterOf().on('trafficEntryPromoted', callback)
  }

  private trafficCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noTrafficOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
