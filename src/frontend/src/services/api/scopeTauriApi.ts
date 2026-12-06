import { invoke } from '@tauri-apps/api/core'

import type { ScopeConfig, ScopeRule } from './apiTypes'

export const scopeTauriApi = {
  getScope(): Promise<ScopeConfig> {
    return invoke('get_scope')
  },

  saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return invoke('save_scope', { config })
  },

  parseRulesYaml(yaml: string, kind: string): Promise<ScopeRule[]> {
    return invoke('scope_parse_rules_yaml', { yaml, kind })
  }
}
