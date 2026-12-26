import { invoke } from '@tauri-apps/api/core'
import type { CliSettingsInput, CliSettingsView, GenerateCliTokenResult } from './cliTypes'

/** CLI 接入设置通信层（仅桌面 Tauri 可用；Web 调试桥不暴露）。 */
export const cliTauriApi = {
  getCliSettings(): Promise<CliSettingsView> {
    return invoke<CliSettingsView>('get_cli_settings')
  },

  saveCliSettings(settings: CliSettingsInput): Promise<CliSettingsView> {
    return invoke<CliSettingsView>('save_cli_settings', { settings })
  },

  generateCliToken(): Promise<GenerateCliTokenResult> {
    return invoke<GenerateCliTokenResult>('generate_cli_token')
  },

  getCliToken(): Promise<string> {
    return invoke<string>('get_cli_token')
  }
}
