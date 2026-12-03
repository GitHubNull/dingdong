import type { FirewallStatus } from './firewallTypes'
import { SettingsIpcApiBase } from './settingsIpcBase'
import { i18n } from '@/i18n'

export abstract class FirewallIpcApiBase extends SettingsIpcApiBase {
  getFirewallStatus(): Promise<FirewallStatus> {
    return this.ipcCall('firewall.status', () =>
      this.firewallCall<FirewallStatus>('getFirewallStatus')
    )
  }

  ensureFirewallRule(auto: boolean): Promise<FirewallStatus> {
    return this.ipcCall('firewall.ensure', () =>
      this.firewallCall<FirewallStatus>('ensureFirewallRule', auto)
    )
  }

  private firewallCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as unknown as Record<string, unknown>
    const fn = adapter[method]
    if (typeof fn !== 'function') {
      throw new Error(i18n.global.t('common.api.noFirewallOp', { method }))
    }
    return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
  }
}
