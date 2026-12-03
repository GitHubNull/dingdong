import { normalizeFirewallStatus, type FirewallStatus } from './firewallTypes'
import { SettingsWebDebugBase } from './settingsWebDebugBase'
import { i18n } from '@/i18n'

const WRITE_OPS = i18n.global.t('common.api.firewallWriteOnly')

/**
 * 调试桥白名单只含 get_firewall_status；ensure_firewall_rule 会触发 UAC 提权，按项目政策排除。
 */
export abstract class FirewallWebDebugBase extends SettingsWebDebugBase {
  async getFirewallStatus(): Promise<FirewallStatus> {
    return normalizeFirewallStatus(await this.wsTransport().invoke('get_firewall_status'))
  }

  ensureFirewallRule(_auto: boolean): Promise<FirewallStatus> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
