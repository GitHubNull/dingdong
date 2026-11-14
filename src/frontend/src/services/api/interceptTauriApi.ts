import { invoke } from '@tauri-apps/api/core'

export const interceptTauriApi = {
  setRules(rules: unknown[]): Promise<unknown[]> {
    return invoke<unknown[]>('set_intercept_rules', { rules })
  }
}
