import { mapTrafficPage, normalizeTrafficConfig, type TrafficConfig, type TrafficPage } from './trafficTypes'
import { WsWebDebugBase } from './wsWebDebugBase'

const WRITE_OPS = '调试桥仅支持流量日志只读操作（查看录制状态与列表），录制与捕获过滤器修改请使用桌面窗口'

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
