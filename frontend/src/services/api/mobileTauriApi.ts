import { invoke } from '@tauri-apps/api/core'
import { normalizeProxyQrPayload, type ProxyQrPayload } from './mobileTypes'

export const mobileTauriApi = {
  getLanAddresses(): Promise<string[]> {
    return invoke('get_lan_addresses')
  },

  async getProxyQrPayload(): Promise<ProxyQrPayload> {
    return normalizeProxyQrPayload(await invoke('get_proxy_qr_payload'))
  },

  getCaPem(): Promise<string> {
    return invoke('get_ca_pem')
  }
}
