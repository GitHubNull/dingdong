import type { IntruderRunConfig } from './intruderTypes'
import { TrafficWebDebugBase } from './trafficWebDebugBase'

/**
 * 调试桥支持入侵器命令（白名单 69 项），但 intruder:progress / intruder:finished
 * 事件不在 9 个转发事件内，浏览器调试下结果表收不到实时进度。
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
