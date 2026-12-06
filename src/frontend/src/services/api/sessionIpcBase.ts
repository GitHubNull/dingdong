import type { SettingsScope } from './settingsTypes'
import type {
  SessionApplyResult,
  SessionDiffResult,
  SessionImportOutcome,
  SessionParseResult,
  SessionTabImportOutcome,
  SessionTabKey
} from './sessionTypes'
import { FirewallIpcApiBase } from './firewallIpcBase'
import { i18n } from '@/i18n'

export abstract class SessionIpcApiBase extends FirewallIpcApiBase {
  sessionParseMessage(rawBase64: string): Promise<SessionParseResult> {
    return this.sessionCall('session.parseMessage', 'sessionParseMessage', rawBase64)
  }

  sessionDiffMessage(sessionId: string, rawBase64: string): Promise<SessionDiffResult> {
    return this.sessionCall('session.diffMessage', 'sessionDiffMessage', sessionId, rawBase64)
  }

  sessionApplyToRequest(
    sessionId: string,
    requestData: Record<string, unknown>
  ): Promise<SessionApplyResult> {
    return this.sessionCall('session.applyToRequest', 'sessionApplyToRequest', sessionId, requestData)
  }

  sessionExportYaml(): Promise<string> {
    return this.sessionCall('session.exportYaml', 'sessionExportYaml')
  }

  sessionImportYaml(yaml: string, scope: SettingsScope): Promise<SessionImportOutcome> {
    return this.sessionCall('session.importYaml', 'sessionImportYaml', yaml, scope)
  }

  sessionExportTabYaml(tab: SessionTabKey): Promise<string> {
    return this.sessionCall('session.exportTabYaml', 'sessionExportTabYaml', tab)
  }

  sessionImportTabYaml(
    tab: SessionTabKey,
    yaml: string,
    scope: SettingsScope
  ): Promise<SessionTabImportOutcome> {
    return this.sessionCall('session.importTabYaml', 'sessionImportTabYaml', tab, yaml, scope)
  }

  private sessionCall<T>(operation: string, method: string, ...args: unknown[]): Promise<T> {
    return this.ipcCall(operation, () => {
      const adapter = this.adapterOf() as unknown as Record<string, unknown>
      const fn = adapter[method]
      if (typeof fn !== 'function') {
        throw new Error(i18n.global.t('common.api.noSessionOp', { method }))
      }
      return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
    })
  }
}
