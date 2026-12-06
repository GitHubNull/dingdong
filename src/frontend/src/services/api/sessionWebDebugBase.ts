import type { SettingsScope } from './settingsTypes'
import type {
  SessionApplyResult,
  SessionDiffResult,
  SessionImportOutcome,
  SessionParseResult,
  SessionTabImportOutcome,
  SessionTabKey
} from './sessionTypes'
import { FirewallWebDebugBase } from './firewallWebDebugBase'

const IMPORT_WRITE = '调试桥不支持导入会话配置，请使用桌面窗口'

export abstract class SessionWebDebugBase extends FirewallWebDebugBase {
  async sessionParseMessage(rawBase64: string): Promise<SessionParseResult> {
    return this.wsTransport().invoke('session_parse_message', { raw_base64: rawBase64 })
  }

  async sessionDiffMessage(sessionId: string, rawBase64: string): Promise<SessionDiffResult> {
    return this.wsTransport().invoke('session_diff_message', {
      session_id: sessionId,
      raw_base64: rawBase64
    })
  }

  async sessionApplyToRequest(
    sessionId: string,
    requestData: Record<string, unknown>
  ): Promise<SessionApplyResult> {
    return this.wsTransport().invoke('session_apply_to_request', {
      session_id: sessionId,
      request_data: requestData
    })
  }

  async sessionExportYaml(): Promise<string> {
    return this.wsTransport().invoke('session_export_yaml')
  }

  sessionImportYaml(_yaml: string, _scope: SettingsScope): Promise<SessionImportOutcome> {
    return Promise.reject(new Error(IMPORT_WRITE))
  }

  async sessionExportTabYaml(tab: SessionTabKey): Promise<string> {
    return this.wsTransport().invoke('session_export_tab_yaml', { tab })
  }

  sessionImportTabYaml(
    _tab: SessionTabKey,
    _yaml: string,
    _scope: SettingsScope
  ): Promise<SessionTabImportOutcome> {
    return Promise.reject(new Error(IMPORT_WRITE))
  }
}
