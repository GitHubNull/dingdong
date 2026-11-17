import { hammerTauriApi } from './hammerTauriApi'
import type { HammerStartParams, HammerTemplate } from './hammerTypes'
import { MockAdapterBase } from './mockAdapterBase'

export class HammerAdapterBase extends MockAdapterBase {
  listHammerTemplates(): Promise<HammerTemplate[]> {
    return hammerTauriApi.listTemplates()
  }

  validateHammerScript(scriptText: string): Promise<void> {
    return hammerTauriApi.validateScript(scriptText)
  }

  startHammer(params: HammerStartParams): Promise<void> {
    return hammerTauriApi.start(params)
  }

  stopHammer(): Promise<void> {
    return hammerTauriApi.stop()
  }

  hammerStatus(): Promise<{ running: boolean }> {
    return hammerTauriApi.status()
  }
}
