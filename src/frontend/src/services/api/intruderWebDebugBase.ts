import type { IntruderRunConfig } from './intruderTypes'
import { TrafficWebDebugBase } from './trafficWebDebugBase'

/**
 * 调试桥支持入侵器命令；intruder:progress / intruder:finished 经服务端转发，
 * 由 WebDebugAdapter 的 EVENT_MAP 映射到 intruderProgress/intruderFinished。
 */
export abstract class IntruderWebDebugBase extends TrafficWebDebugBase {
  intruderRun(config: IntruderRunConfig): Promise<void> {
    return this.wsTransport().invoke('intruder_run', { config })
  }

  intruderPause(attackId: string): Promise<void> {
    return this.wsTransport().invoke('intruder_pause', { attack_id: attackId })
  }

  intruderResume(attackId: string): Promise<void> {
    return this.wsTransport().invoke('intruder_resume', { attack_id: attackId })
  }

  intruderStop(attackId: string): Promise<void> {
    return this.wsTransport().invoke('intruder_stop', { attack_id: attackId })
  }
}
