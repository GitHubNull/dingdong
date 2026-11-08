import { mapTrafficPage, normalizeTrafficConfig, type TrafficConfig, type TrafficPage } from './trafficTypes'
import { WsWebDebugBase } from './wsWebDebugBase'
import { i18n } from '@/i18n'

const WRITE_OPS = i18n.global.t('common.api.trafficWriteOnly')

export abstract class TrafficWebDebugBase extends WsWebDebugBase {
  async getTrafficConfig(): Promise<TrafficConfig> {
    return normalizeTrafficConfig(await this.wsTransport().invoke('get_traffic_config'))
  }

  async getTrafficRequests(beforeId?: number | null, limit?: number): Promise<TrafficPage> {
    const page = await this.wsTransport().invoke('get_traffic_requests', {
      before_id: beforeId ?? null,
      limit: limit ?? 200
    })
    return mapTrafficPage(page)
  }

  saveTrafficConfig(_config: TrafficConfig): Promise<TrafficConfig> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  setTrafficRecording(_recording: boolean): Promise<TrafficConfig> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  removeTrafficEntries(_ids: string[]): Promise<number> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  clearTraffic(): Promise<number> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
