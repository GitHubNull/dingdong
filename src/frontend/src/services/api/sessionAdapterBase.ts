import { sessionTauriApi } from './sessionTauriApi'
import type { SettingsScope } from './settingsTypes'
import type {
  SessionApplyResult,
  SessionDiffResult,
  SessionImportOutcome,
  SessionParseResult,
  SessionTabImportOutcome,
  SessionTabKey
} from './sessionTypes'
import { FirewallAdapterBase } from './firewallAdapterBase'

export class SessionAdapterBase extends FirewallAdapterBase {
  sessionParseMessage(rawBase64: string): Promise<SessionParseResult> {
    return sessionTauriApi.parseMessage(rawBase64)
  }

  sessionDiffMessage(sessionId: string, rawBase64: string): Promise<SessionDiffResult> {
    return sessionTauriApi.diffMessage(sessionId, rawBase64)
  }

  sessionApplyToRequest(
    sessionId: string,
    requestData: Record<string, unknown>
  ): Promise<SessionApplyResult> {
    return sessionTauriApi.applyToRequest(sessionId, requestData)
  }

  sessionExportYaml(): Promise<string> {
    return sessionTauriApi.exportYaml()
  }

  sessionImportYaml(yaml: string, scope: SettingsScope): Promise<SessionImportOutcome> {
    return sessionTauriApi.importYaml(yaml, scope)
  }

  sessionExportTabYaml(tab: SessionTabKey): Promise<string> {
    return sessionTauriApi.exportTabYaml(tab)
  }

  sessionImportTabYaml(
    tab: SessionTabKey,
    yaml: string,
    scope: SettingsScope
  ): Promise<SessionTabImportOutcome> {
    return sessionTauriApi.importTabYaml(tab, yaml, scope)
  }
}
