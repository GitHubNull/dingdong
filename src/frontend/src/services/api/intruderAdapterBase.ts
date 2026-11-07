import { intruderTauriApi } from './intruderTauriApi'
import type { IntruderRunConfig } from './intruderTypes'
import { TrafficAdapterBase } from './trafficAdapterBase'

export class IntruderAdapterBase extends TrafficAdapterBase {
  intruderRun(config: IntruderRunConfig): Promise<void> {
    return intruderTauriApi.run(config)
  }

  intruderPause(attackId: string): Promise<void> {
    return intruderTauriApi.pause(attackId)
  }

  intruderResume(attackId: string): Promise<void> {
    return intruderTauriApi.resume(attackId)
  }

  intruderStop(attackId: string): Promise<void> {
    return intruderTauriApi.stop(attackId)
  }
}
