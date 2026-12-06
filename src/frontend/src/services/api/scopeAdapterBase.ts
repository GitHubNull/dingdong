import type { ScopeConfig, ScopeRule } from './apiTypes'
import { scopeTauriApi } from './scopeTauriApi'
import { SessionAdapterBase } from './sessionAdapterBase'

export class ScopeAdapterBase extends SessionAdapterBase {
  getScope(): Promise<ScopeConfig> {
    return scopeTauriApi.getScope()
  }

  saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return scopeTauriApi.saveScope(config)
  }

  scopeParseRulesYaml(yaml: string, kind: string): Promise<ScopeRule[]> {
    return scopeTauriApi.parseRulesYaml(yaml, kind)
  }
}
