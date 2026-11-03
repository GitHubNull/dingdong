import { trafficTauriApi } from './trafficTauriApi'
import type { TrafficConfig, TrafficPage } from './trafficTypes'
import { WsAdapterBase } from './wsAdapterBase'

export class TrafficAdapterBase extends WsAdapterBase {
  getTrafficConfig(): Promise<TrafficConfig> {
    return trafficTauriApi.getConfig()
  }

  saveTrafficConfig(config: TrafficConfig): Promise<TrafficConfig> {
    return trafficTauriApi.saveConfig(config)
  }

  setTrafficRecording(recording: boolean): Promise<TrafficConfig> {
    return trafficTauriApi.setRecording(recording)
  }

  getTrafficRequests(beforeId?: number | null, limit?: number): Promise<TrafficPage> {
    return trafficTauriApi.getPage(beforeId, limit)
  }

  removeTrafficEntries(ids: string[]): Promise<number> {
    return trafficTauriApi.removeEntries(ids.map(Number).filter((id) => Number.isFinite(id)))
  }

  clearTraffic(): Promise<number> {
    return trafficTauriApi.clear()
  }
}
