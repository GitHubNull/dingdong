import type { ScopeConfig, ScopeRule } from './apiTypes'
import { SessionWebDebugBase } from './sessionWebDebugBase'

/**
 * 调试桥白名单含只读 scope_parse_rules_yaml；写操作 get/save_scope 中 save 为写类，
 * 但调试桥历史上已放行（本地调试用途），保持现状。
 */
export abstract class ScopeWebDebugBase extends SessionWebDebugBase {
  getScope(): Promise<ScopeConfig> {
    return this.wsTransport().invoke('get_scope')
  }

  saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return this.wsTransport().invoke('save_scope', { config })
  }

  scopeParseRulesYaml(yaml: string, kind: string): Promise<ScopeRule[]> {
    return this.wsTransport().invoke('scope_parse_rules_yaml', { yaml, kind })
  }
}
