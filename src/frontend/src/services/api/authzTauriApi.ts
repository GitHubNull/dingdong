import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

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

type AuthzEventCallback = (data: any) => void

/**
 * 权限测试特性 API（仿 hammerTauriApi 先例独立成文件）。
 * authz:* 事件订阅自持，initialize 由 TauriAdapter.connect 统一触发。
 */
class AuthzTauriApiService {
  private eventListeners: Map<string, AuthzEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        const bindings: Array<[string, string]> = [
          ['authz:progress', 'authzProgress'],
          ['authz:finished', 'authzFinished'],
          ['authz:targetsChanged', 'authzTargetsChanged']
        ]
        for (const [event, key] of bindings) {
          const unlisten = await listen(event, (payload) => this.emitEvent(key, payload.payload))
          this.unlisteners.push(unlisten)
        }
      } catch (error) {
        console.warn('Failed to listen for authz events:', error)
      }
    })()
    return this.initializePromise
  }

  async listTargets(): Promise<AuthzTarget[]> {
    return invoke<AuthzTarget[]>('authz_list_targets')
  }

  async getTarget(id: number): Promise<AuthzTargetDetail | null> {
    return invoke<AuthzTargetDetail | null>('authz_get_target', { id })
  }

  async listAllResults(targetId?: number | null, limit?: number): Promise<AuthzResultListItem[]> {
    return invoke<AuthzResultListItem[]>('authz_list_all_results', {
      targetId: targetId ?? null,
      limit: limit ?? null
    })
  }

  async clearRuns(): Promise<void> {
    await invoke('authz_clear_runs')
  }

  async saveTarget(target: AuthzTargetInput): Promise<number> {
    return invoke<number>('authz_save_target', { target })
  }

  async deleteTarget(id: number): Promise<void> {
    await invoke('authz_delete_target', { id })
  }

  async listRules(): Promise<AuthzRule[]> {
    return invoke<AuthzRule[]>('authz_list_rules')
  }

  async saveRule(rule: AuthzRule): Promise<number> {
    return invoke<number>('authz_save_rule', { rule })
  }

  async deleteRule(id: number): Promise<void> {
    await invoke('authz_delete_rule', { id })
  }

  async getConfig(): Promise<AuthzConfig> {
    return invoke<AuthzConfig>('authz_get_config')
  }

  async saveConfig(config: AuthzConfig): Promise<void> {
    await invoke('authz_save_config', { config })
  }

  async startRun(params: AuthzStartParams): Promise<number> {
    return invoke<number>('authz_start_run', { params })
  }

  async cancelRun(runId: number): Promise<void> {
    await invoke('authz_cancel_run', { runId })
  }

  async listRuns(limit?: number): Promise<AuthzRun[]> {
    return invoke<AuthzRun[]>('authz_list_runs', { limit })
  }

  async listResults(runId: number): Promise<AuthzResultRow[]> {
    return invoke<AuthzResultRow[]>('authz_list_results', { runId })
  }

  async getResultDetail(id: number): Promise<AuthzResultDetail | null> {
    return invoke<AuthzResultDetail | null>('authz_get_result_detail', { id })
  }

  async deleteRun(id: number): Promise<void> {
    await invoke('authz_delete_run', { id })
  }

  // ---------- Scope ----------

  async listScopeEntries(): Promise<AuthzScopeEntry[]> {
    return invoke<AuthzScopeEntry[]>('authz_list_scope_entries')
  }

  async saveScopeEntry(entry: AuthzScopeEntry): Promise<number> {
    return invoke<number>('authz_save_scope_entry', { entry })
  }

  async deleteScopeEntry(id: number): Promise<void> {
    await invoke('authz_delete_scope_entry', { id })
  }

  async getAutoState(): Promise<AuthzAutoState> {
    return invoke<AuthzAutoState>('authz_get_auto_state')
  }

  async clearDedupKeys(): Promise<void> {
    await invoke('authz_clear_dedup_keys')
  }

  async exportScopeYaml(): Promise<string> {
    return invoke<string>('authz_export_scope_yaml')
  }

  async importScopeYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return invoke<AuthzImportResult>('authz_import_scope_yaml', { yaml, mode })
  }

  // ---------- 去重配置 ----------

  async listDedupConfigs(): Promise<AuthzDedupConfig[]> {
    return invoke<AuthzDedupConfig[]>('authz_list_dedup_configs')
  }

  async saveDedupConfig(config: AuthzDedupConfig): Promise<number> {
    return invoke<number>('authz_save_dedup_config', { config })
  }

  async deleteDedupConfig(id: number): Promise<void> {
    await invoke('authz_delete_dedup_config', { id })
  }

  async exportDedupYaml(): Promise<string> {
    return invoke<string>('authz_export_dedup_yaml')
  }

  async importDedupYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return invoke<AuthzImportResult>('authz_import_dedup_yaml', { yaml, mode })
  }

  // ---------- API 提取规则 ----------

  async listApiRules(): Promise<AuthzApiRule[]> {
    return invoke<AuthzApiRule[]>('authz_list_api_rules')
  }

  async saveApiRule(rule: AuthzApiRule): Promise<number> {
    return invoke<number>('authz_save_api_rule', { rule })
  }

  async deleteApiRule(id: number): Promise<void> {
    await invoke('authz_delete_api_rule', { id })
  }

  async testApiRule(
    rule: AuthzApiRule,
    sample: { path: string; query: string; headers: string; body: string; contentType: string }
  ): Promise<string> {
    return invoke<string>('authz_test_api_rule', {
      rule,
      path: sample.path,
      query: sample.query,
      headers: sample.headers,
      body: sample.body,
      contentType: sample.contentType
    })
  }

  async exportApiRulesYaml(): Promise<string> {
    return invoke<string>('authz_export_api_rules_yaml')
  }

  async importApiRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return invoke<AuthzImportResult>('authz_import_api_rules_yaml', { yaml, mode })
  }

  async reextractTargets(): Promise<number> {
    return invoke<number>('authz_reextract_targets')
  }

  // ---------- 规则组 YAML ----------

  async exportRulesYaml(): Promise<string> {
    return invoke<string>('authz_export_rules_yaml')
  }

  async importRulesYaml(yaml: string, mode: 'merge' | 'replace'): Promise<AuthzImportResult> {
    return invoke<AuthzImportResult>('authz_import_rules_yaml', { yaml, mode })
  }

  // ---------- 测试信息与报告 ----------

  async getTestInfo(): Promise<AuthzTestInfo> {
    return invoke<AuthzTestInfo>('authz_get_test_info')
  }

  async saveTestInfo(info: AuthzTestInfo): Promise<void> {
    await invoke('authz_save_test_info', { info })
  }

  async clearTestInfo(): Promise<void> {
    await invoke('authz_clear_test_info')
  }

  async exportReport(format: 'html' | 'md', runId?: number | null): Promise<AuthzReportOutput> {
    return invoke<AuthzReportOutput>('authz_export_report', { format, runId: runId ?? null })
  }

  /** 批量发送到权限测试（带 API 去重） */
  async createTargets(requestIds: number[]): Promise<AuthzBatchResult> {
    return invoke<AuthzBatchResult>('authz_create_targets', { requestIds })
  }

  onProgress(callback: (data: AuthzProgressPayload) => void): void {
    this.addEventListener('authzProgress', callback)
  }

  onFinished(callback: (data: AuthzFinishedPayload) => void): void {
    this.addEventListener('authzFinished', callback)
  }

  onTargetsChanged(callback: () => void): void {
    this.addEventListener('authzTargetsChanged', callback)
  }

  private addEventListener(event: string, callback: AuthzEventCallback): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)
  }

  private emitEvent(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event) || []
    for (const callback of listeners) {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error)
      }
    }
  }
}

export const authzTauriApi = new AuthzTauriApiService()
