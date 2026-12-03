import { invoke } from '@tauri-apps/api/core'
import { normalizeFirewallStatus, type FirewallStatus } from './firewallTypes'

export const firewallTauriApi = {
  async getFirewallStatus(): Promise<FirewallStatus> {
    return normalizeFirewallStatus(await invoke('get_firewall_status'))
  },

  async ensureFirewallRule(auto: boolean): Promise<FirewallStatus> {
    return normalizeFirewallStatus(await invoke('ensure_firewall_rule', { auto }))
  }
}
