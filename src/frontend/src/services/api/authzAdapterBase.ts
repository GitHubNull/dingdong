import { authzTauriApi } from './authzTauriApi'
import type {
  AuthzApiRule,
  AuthzAutoState,
  AuthzBatchResult,
  AuthzConfig,
  AuthzDedupConfig,
  AuthzImportResult,
  AuthzReportOutput,
  AuthzResultDetail,
  AuthzResultListItem,
  AuthzResultRow,
  AuthzRule,
  AuthzRun,
  AuthzScopeEntry,
  AuthzStartParams,
  AuthzTarget,
  AuthzTargetDetail,
  AuthzTargetInput,
  AuthzTestInfo
} from './authzTypes'
import { SessionAdapterBase } from './sessionAdapterBase'

export class AuthzAdapterBase extends SessionAdapterBase {
  authzListTargets(): Promise<AuthzTarget[]> {
    return authzTauriApi.listTargets()
  }

  authzGetTarget(id: number): Promise<AuthzTargetDetail | null> {
    return authzTauriApi.getTarget(id)
  }

  authzListAllResults(targetId?: number | null, limit?: number): Promise<AuthzResultListItem[]> {
    return authzTauriApi.listAllResults(targetId, limit)
  }

  authzClearRuns(): Promise<void> {
    return authzTauriApi.clearRuns()
  }

  authzSaveTarget(target: AuthzTargetInput): Promise<number> {
    return authzTauriApi.saveTarget(target)
  }

  authzDeleteTarget(id: number): Promise<void> {
    return authzTauriApi.deleteTarget(id)
  }

  authzListRules(): Promise<AuthzRule[]> {
    return authzTauriApi.listRules()
  }

  authzSaveRule(rule: AuthzRule): Promise<number> {
    return authzTauriApi.saveRule(rule)
  }

  authzDeleteRule(id: number): Promise<void> {
    return authzTauriApi.deleteRule(id)
  }

  authzGetConfig(): Promise<AuthzConfig> {
    return authzTauriApi.getConfig()
  }

  authzSaveConfig(config: AuthzConfig): Promise<void> {
    return authzTauriApi.saveConfig(config)
  }

  authzStartRun(params: AuthzStartParams): Promise<number> {
    return authzTauriApi.startRun(params)
  }

  authzCancelRun(runId: number): Promise<void> {
    return authzTauriApi.cancelRun(runId)
  }

  authzListRuns(limit?: number): Promise<AuthzRun[]> {
    return authzTauriApi.listRuns(limit)
  }

  authzListResults(runId: number): Promise<AuthzResultRow[]> {
    return authzTauriApi.listResults(runId)
  }

  authzGetResultDetail(id: number): Promise<AuthzResultDetail | null> {
    return authzTauriApi.getResultDetail(id)
  }

  authzDeleteRun(id: number): Promise<void> {
    return authzTauriApi.deleteRun(id)
  }

  authzListScopeEntries(): Promise<AuthzScopeEntry[]> {
    return authzTauriApi.listScopeEntries()
  }

  authzSaveScopeEntry(entry: AuthzScopeEntry): Promise<number> {
    return authzTauriApi.saveScopeEntry(entry)
  }

  authzDeleteScopeEntry(id: number): Promise<void> {
    return authzTauriApi.deleteScopeEntry(id)
  }

  authzGetAutoState(): Promise<AuthzAutoState> {
    return authzTauriApi.getAutoState()
  }

  authzClearDedupKeys(): Promise<void> {
    return authzTauriApi.clearDedupKeys()
  }

  authzExportScopeYaml(): Promise<string> {
    return authzTauriApi.exportScopeYaml()
  }

  authzImportScopeYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return authzTauriApi.importScopeYaml(yaml, mode)
  }

  authzListDedupConfigs(): Promise<AuthzDedupConfig[]> {
    return authzTauriApi.listDedupConfigs()
  }

  authzSaveDedupConfig(config: AuthzDedupConfig): Promise<number> {
    return authzTauriApi.saveDedupConfig(config)
  }

  authzDeleteDedupConfig(id: number): Promise<void> {
    return authzTauriApi.deleteDedupConfig(id)
  }

  authzExportDedupYaml(): Promise<string> {
    return authzTauriApi.exportDedupYaml()
  }

  authzImportDedupYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return authzTauriApi.importDedupYaml(yaml, mode)
  }

  authzListApiRules(): Promise<AuthzApiRule[]> {
    return authzTauriApi.listApiRules()
  }

  authzSaveApiRule(rule: AuthzApiRule): Promise<number> {
    return authzTauriApi.saveApiRule(rule)
  }

  authzDeleteApiRule(id: number): Promise<void> {
    return authzTauriApi.deleteApiRule(id)
  }

  authzTestApiRule(
    rule: AuthzApiRule,
    sample: { path: string; query: string; headers: string; body: string; contentType: string }
  ): Promise<string> {
    return authzTauriApi.testApiRule(rule, sample)
  }

  authzExportApiRulesYaml(): Promise<string> {
    return authzTauriApi.exportApiRulesYaml()
  }

  authzImportApiRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return authzTauriApi.importApiRulesYaml(yaml, mode)
  }

  authzReextractTargets(): Promise<number> {
    return authzTauriApi.reextractTargets()
  }

  authzExportRulesYaml(): Promise<string> {
    return authzTauriApi.exportRulesYaml()
  }

  authzImportRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return authzTauriApi.importRulesYaml(yaml, mode)
  }

  authzGetTestInfo(): Promise<AuthzTestInfo> {
    return authzTauriApi.getTestInfo()
  }

  authzSaveTestInfo(info: AuthzTestInfo): Promise<void> {
    return authzTauriApi.saveTestInfo(info)
  }

  authzClearTestInfo(): Promise<void> {
    return authzTauriApi.clearTestInfo()
  }

  authzExportReport(format: 'html' | 'md', runId?: number | null): Promise<AuthzReportOutput> {
    return authzTauriApi.exportReport(format, runId)
  }

  authzCreateTargets(requestIds: number[]): Promise<AuthzBatchResult> {
    return authzTauriApi.createTargets(requestIds)
  }
}
