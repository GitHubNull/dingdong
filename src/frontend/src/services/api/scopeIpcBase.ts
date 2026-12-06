import type { ScopeConfig, ScopeRule } from './apiTypes'
import { SessionIpcApiBase } from './sessionIpcBase'
import { i18n } from '@/i18n'

export abstract class ScopeIpcApiBase extends SessionIpcApiBase {
  getScope(): Promise<ScopeConfig> {
    return this.scopeCall('scope.get', 'getScope')
  }

  saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return this.scopeCall('scope.save', 'saveScope', config)
  }

  scopeParseRulesYaml(yaml: string, kind: string): Promise<ScopeRule[]> {
    return this.scopeCall('scope.parseRulesYaml', 'scopeParseRulesYaml', yaml, kind)
  }

  private scopeCall<T>(operation: string, method: string, ...args: unknown[]): Promise<T> {
    return this.ipcCall(operation, () => {
      const adapter = this.adapterOf() as unknown as Record<string, unknown>
      const fn = adapter[method]
      if (typeof fn !== 'function') {
        throw new Error(i18n.global.t('common.api.noScopeOp', { method }))
      }
      return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
    })
  }
}
