import type {
  AuthzApiRule,
  AuthzAutoState,
  AuthzBatchResult,
  AuthzConfig,
  AuthzDedupConfig,
  AuthzFinishedPayload,
  AuthzImportResult,
  AuthzProgressPayload,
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
import { SessionIpcApiBase } from './sessionIpcBase'
import { i18n } from '@/i18n'

export abstract class AuthzIpcApiBase extends SessionIpcApiBase {
  authzListTargets(): Promise<AuthzTarget[]> {
    return this.ipcCall('authz.targets', () => this.authzCall<AuthzTarget[]>('authzListTargets'))
  }

  authzGetTarget(id: number): Promise<AuthzTargetDetail | null> {
    return this.ipcCall('authz.getTarget', () => this.authzCall<AuthzTargetDetail | null>('authzGetTarget', id))
  }

  authzListAllResults(targetId?: number | null, limit?: number): Promise<AuthzResultListItem[]> {
    return this.ipcCall('authz.allResults', () => this.authzCall<AuthzResultListItem[]>('authzListAllResults', targetId, limit))
  }

  authzClearRuns(): Promise<void> {
    return this.ipcCall('authz.clearRuns', () => this.authzCall<void>('authzClearRuns'))
  }

  authzSaveTarget(target: AuthzTargetInput): Promise<number> {
    return this.ipcCall('authz.saveTarget', () => this.authzCall<number>('authzSaveTarget', target))
  }

  authzDeleteTarget(id: number): Promise<void> {
    return this.ipcCall('authz.deleteTarget', () => this.authzCall<void>('authzDeleteTarget', id))
  }

  authzListRules(): Promise<AuthzRule[]> {
    return this.ipcCall('authz.rules', () => this.authzCall<AuthzRule[]>('authzListRules'))
  }

  authzSaveRule(rule: AuthzRule): Promise<number> {
    return this.ipcCall('authz.saveRule', () => this.authzCall<number>('authzSaveRule', rule))
  }

  authzDeleteRule(id: number): Promise<void> {
    return this.ipcCall('authz.deleteRule', () => this.authzCall<void>('authzDeleteRule', id))
  }

  authzGetConfig(): Promise<AuthzConfig> {
    return this.ipcCall('authz.config', () => this.authzCall<AuthzConfig>('authzGetConfig'))
  }

  authzSaveConfig(config: AuthzConfig): Promise<void> {
    return this.ipcCall('authz.saveConfig', () => this.authzCall<void>('authzSaveConfig', config))
  }

  authzStartRun(params: AuthzStartParams): Promise<number> {
    return this.ipcCall('authz.startRun', () => this.authzCall<number>('authzStartRun', params))
  }

  authzCancelRun(runId: number): Promise<void> {
    return this.ipcCall('authz.cancelRun', () => this.authzCall<void>('authzCancelRun', runId))
  }

  authzListRuns(limit?: number): Promise<AuthzRun[]> {
    return this.ipcCall('authz.runs', () => this.authzCall<AuthzRun[]>('authzListRuns', limit))
  }

  authzListResults(runId: number): Promise<AuthzResultRow[]> {
    return this.ipcCall('authz.results', () => this.authzCall<AuthzResultRow[]>('authzListResults', runId))
  }

  authzGetResultDetail(id: number): Promise<AuthzResultDetail | null> {
    return this.ipcCall('authz.resultDetail', () => this.authzCall<AuthzResultDetail | null>('authzGetResultDetail', id))
  }

  authzDeleteRun(id: number): Promise<void> {
    return this.ipcCall('authz.deleteRun', () => this.authzCall<void>('authzDeleteRun', id))
  }

  authzListScopeEntries(): Promise<AuthzScopeEntry[]> {
    return this.ipcCall('authz.scope', () => this.authzCall<AuthzScopeEntry[]>('authzListScopeEntries'))
  }

  authzSaveScopeEntry(entry: AuthzScopeEntry): Promise<number> {
    return this.ipcCall('authz.saveScope', () => this.authzCall<number>('authzSaveScopeEntry', entry))
  }

  authzDeleteScopeEntry(id: number): Promise<void> {
    return this.ipcCall('authz.deleteScope', () => this.authzCall<void>('authzDeleteScopeEntry', id))
  }

  authzGetAutoState(): Promise<AuthzAutoState> {
    return this.ipcCall('authz.autoState', () => this.authzCall<AuthzAutoState>('authzGetAutoState'))
  }

  authzClearDedupKeys(): Promise<void> {
    return this.ipcCall('authz.clearDedup', () => this.authzCall<void>('authzClearDedupKeys'))
  }

  authzExportScopeYaml(): Promise<string> {
    return this.ipcCall('authz.exportScope', () => this.authzCall<string>('authzExportScopeYaml'))
  }

  authzImportScopeYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return this.ipcCall('authz.importScope', () => this.authzCall<AuthzImportResult>('authzImportScopeYaml', yaml, mode))
  }

  authzListDedupConfigs(): Promise<AuthzDedupConfig[]> {
    return this.ipcCall('authz.dedup', () => this.authzCall<AuthzDedupConfig[]>('authzListDedupConfigs'))
  }

  authzSaveDedupConfig(config: AuthzDedupConfig): Promise<number> {
    return this.ipcCall('authz.saveDedup', () => this.authzCall<number>('authzSaveDedupConfig', config))
  }

  authzDeleteDedupConfig(id: number): Promise<void> {
    return this.ipcCall('authz.deleteDedup', () => this.authzCall<void>('authzDeleteDedupConfig', id))
  }

  authzExportDedupYaml(): Promise<string> {
    return this.ipcCall('authz.exportDedup', () => this.authzCall<string>('authzExportDedupYaml'))
  }

  authzImportDedupYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return this.ipcCall('authz.importDedup', () => this.authzCall<AuthzImportResult>('authzImportDedupYaml', yaml, mode))
  }

  authzListApiRules(): Promise<AuthzApiRule[]> {
    return this.ipcCall('authz.apiRules', () => this.authzCall<AuthzApiRule[]>('authzListApiRules'))
  }

  authzSaveApiRule(rule: AuthzApiRule): Promise<number> {
    return this.ipcCall('authz.saveApiRule', () => this.authzCall<number>('authzSaveApiRule', rule))
  }

  authzDeleteApiRule(id: number): Promise<void> {
    return this.ipcCall('authz.deleteApiRule', () => this.authzCall<void>('authzDeleteApiRule', id))
  }

  authzTestApiRule(
    rule: AuthzApiRule,
    sample: { path: string; query: string; headers: string; body: string; contentType: string }
  ): Promise<string> {
    return this.ipcCall('authz.testApiRule', () => this.authzCall<string>('authzTestApiRule', rule, sample))
  }

  authzExportApiRulesYaml(): Promise<string> {
    return this.ipcCall('authz.exportApiRules', () => this.authzCall<string>('authzExportApiRulesYaml'))
  }

  authzImportApiRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return this.ipcCall('authz.importApiRules', () => this.authzCall<AuthzImportResult>('authzImportApiRulesYaml', yaml, mode))
  }

  authzReextractTargets(): Promise<number> {
    return this.ipcCall('authz.reextract', () => this.authzCall<number>('authzReextractTargets'))
  }

  authzExportRulesYaml(): Promise<string> {
    return this.ipcCall('authz.exportRules', () => this.authzCall<string>('authzExportRulesYaml'))
  }

  authzImportRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return this.ipcCall('authz.importRules', () => this.authzCall<AuthzImportResult>('authzImportRulesYaml', yaml, mode))
  }

  authzGetTestInfo(): Promise<AuthzTestInfo> {
    return this.ipcCall('authz.testInfo', () => this.authzCall<AuthzTestInfo>('authzGetTestInfo'))
  }

  authzSaveTestInfo(info: AuthzTestInfo): Promise<void> {
    return this.ipcCall('authz.saveTestInfo', () => this.authzCall<void>('authzSaveTestInfo', info))
  }

  authzClearTestInfo(): Promise<void> {
    return this.ipcCall('authz.clearTestInfo', () => this.authzCall<void>('authzClearTestInfo'))
  }

  authzExportReport(format: 'html' | 'md', runId?: number | null): Promise<AuthzReportOutput> {
    return this.ipcCall('authz.exportReport', () => this.authzCall<AuthzReportOutput>('authzExportReport', format, runId))
  }

  authzCreateTargets(requestIds: number[]): Promise<AuthzBatchResult> {
    return this.ipcCall('authz.createTargets', () => this.authzCall<AuthzBatchResult>('authzCreateTargets', requestIds))
  }

  onAuthzTargetsChanged(callback: () => void): void {
    this.adapterOf().on('authzTargetsChanged', callback)
  }

  onAuthzProgress(callback: (data: AuthzProgressPayload) => void): void {
    this.adapterOf().on('authzProgress', callback)
  }

  onAuthzFinished(callback: (data: AuthzFinishedPayload) => void): void {
    this.adapterOf().on('authzFinished', callback)
  }

  private authzCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noAuthzOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
