import type { FirewallStatus } from './firewallTypes'
import { firewallTauriApi } from './firewallTauriApi'
import { SettingsAdapterBase } from './settingsAdapterBase'

export class FirewallAdapterBase extends SettingsAdapterBase {
  getFirewallStatus(): Promise<FirewallStatus> {
    return firewallTauriApi.getFirewallStatus()
  }

  ensureFirewallRule(auto: boolean): Promise<FirewallStatus> {
    return firewallTauriApi.ensureFirewallRule(auto)
  }
}
