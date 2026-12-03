import { invoke } from '@tauri-apps/api/core'
import { normalizeAdbInstallResult, normalizeProxyQrPayload, type AdbInstallResult, type ProxyQrPayload } from './mobileTypes'

export const mobileTauriApi = {
  getLanAddresses(): Promise<string[]> {
    return invoke('get_lan_addresses')
  },

  async getProxyQrPayload(): Promise<ProxyQrPayload> {
    return normalizeProxyQrPayload(await invoke('get_proxy_qr_payload'))
  },

  async regenerateMobileNickname(style?: string): Promise<ProxyQrPayload> {
    return normalizeProxyQrPayload(
      await invoke('regenerate_mobile_nickname', { style: style ?? null })
    )
  },

  getCaPem(): Promise<string> {
    return invoke('get_ca_pem')
  },

  async mobileAdbInstallCa(): Promise<AdbInstallResult> {
    return normalizeAdbInstallResult(await invoke('mobile_adb_install_ca'))
  }
}
