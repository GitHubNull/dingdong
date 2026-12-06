import { invoke } from '@tauri-apps/api/core'

import type { SettingsScope } from './settingsTypes'
import type {
  SessionApplyResult,
  SessionDiffResult,
  SessionImportOutcome,
  SessionParseResult,
  SessionTabImportOutcome,
  SessionTabKey
} from './sessionTypes'

class SessionTauriApiService {
  async parseMessage(rawBase64: string): Promise<SessionParseResult> {
    return invoke<SessionParseResult>('session_parse_message', { rawBase64 })
  }

  async diffMessage(sessionId: string, rawBase64: string): Promise<SessionDiffResult> {
    return invoke<SessionDiffResult>('session_diff_message', { sessionId, rawBase64 })
  }

  async applyToRequest(
    sessionId: string,
    requestData: Record<string, unknown>
  ): Promise<SessionApplyResult> {
    return invoke<SessionApplyResult>('session_apply_to_request', { sessionId, requestData })
  }

  async exportYaml(): Promise<string> {
    return invoke<string>('session_export_yaml')
  }

  async importYaml(yaml: string, scope: SettingsScope): Promise<SessionImportOutcome> {
    return invoke<SessionImportOutcome>('session_import_yaml', { yaml, scope })
  }

  async exportTabYaml(tab: SessionTabKey): Promise<string> {
    return invoke<string>('session_export_tab_yaml', { tab })
  }

  async importTabYaml(
    tab: SessionTabKey,
    yaml: string,
    scope: SettingsScope
  ): Promise<SessionTabImportOutcome> {
    return invoke<SessionTabImportOutcome>('session_import_tab_yaml', { tab, yaml, scope })
  }
}

export const sessionTauriApi = new SessionTauriApiService()
