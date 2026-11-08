import { intruderTauriApi } from './intruderTauriApi'
import type { IntruderRunConfig } from './intruderTypes'
import { NetworkAdapterBase } from './networkAdapterBase'

export class IntruderAdapterBase extends NetworkAdapterBase {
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
