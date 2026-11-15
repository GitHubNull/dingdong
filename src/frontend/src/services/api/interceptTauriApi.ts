import { invoke } from '@tauri-apps/api/core'
import type { InterceptConfig } from './interceptTypes'

export const interceptTauriApi = {
  getConfig(): Promise<InterceptConfig> {
    return invoke<InterceptConfig>('get_intercept_config')
  },

  setConfig(config: InterceptConfig): Promise<InterceptConfig> {
    return invoke<InterceptConfig>('set_intercept_config', { config })
  }
}
