import type {
  AuthzApiRule,
  AuthzAutoState,
  AuthzConfig,
  AuthzDedupConfig,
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
import { SessionWebDebugBase } from './sessionWebDebugBase'

/**
 * 调试桥放行权限测试只读命令与运行启动/取消（与 intruder_run/start_hammer 同类的
 * 测试动作）；配置写类命令（save/delete）不在白名单。
 * authz:* 事件经服务端转发，由 WebDebugAdapter 的 EVENT_MAP 映射。
 */
export abstract class AuthzWebDebugBase extends SessionWebDebugBase {
  authzListTargets(): Promise<AuthzTarget[]> {
    return this.wsTransport().invoke('authz_list_targets')
  }

  authzGetTarget(id: number): Promise<AuthzTargetDetail | null> {
    return this.wsTransport().invoke('authz_get_target', { id })
  }

  authzListAllResults(targetId?: number | null, limit?: number): Promise<AuthzResultListItem[]> {
    return this.wsTransport().invoke('authz_list_all_results', {
      target_id: targetId ?? null,
      limit: limit ?? null
    })
  }

  authzClearRuns(): Promise<void> {
    return Promise.reject(new Error('authz_clear_runs 不支持调试桥'))
  }

  authzListRules(): Promise<AuthzRule[]> {
    return this.wsTransport().invoke('authz_list_rules')
  }

  authzGetConfig(): Promise<AuthzConfig> {
    return this.wsTransport().invoke('authz_get_config')
  }

  authzListRuns(limit?: number): Promise<AuthzRun[]> {
    return this.wsTransport().invoke('authz_list_runs', { limit })
  }

  authzListResults(runId: number): Promise<AuthzResultRow[]> {
    return this.wsTransport().invoke('authz_list_results', { run_id: runId })
  }

  authzGetResultDetail(id: number): Promise<AuthzResultDetail | null> {
    return this.wsTransport().invoke('authz_get_result_detail', { id })
  }

  authzStartRun(params: AuthzStartParams): Promise<number> {
    return this.wsTransport().invoke('authz_start_run', { params })
  }

  authzCancelRun(runId: number): Promise<void> {
    return this.wsTransport().invoke('authz_cancel_run', { run_id: runId })
  }

  authzSaveTarget(_target: AuthzTargetInput): Promise<number> {
    return Promise.reject(new Error('authz_save_target 不支持调试桥'))
  }

  authzListScopeEntries(): Promise<AuthzScopeEntry[]> {
    return this.wsTransport().invoke('authz_list_scope_entries')
  }

  authzGetAutoState(): Promise<AuthzAutoState> {
    return this.wsTransport().invoke('authz_get_auto_state')
  }

  authzListDedupConfigs(): Promise<AuthzDedupConfig[]> {
    return this.wsTransport().invoke('authz_list_dedup_configs')
  }

  authzListApiRules(): Promise<AuthzApiRule[]> {
    return this.wsTransport().invoke('authz_list_api_rules')
  }

  authzTestApiRule(
    rule: AuthzApiRule,
    sample: { path: string; query: string; headers: string; body: string; contentType: string }
  ): Promise<string> {
    return this.wsTransport().invoke('authz_test_api_rule', {
      rule,
      path: sample.path,
      query: sample.query,
      headers: sample.headers,
      body: sample.body,
      content_type: sample.contentType
    })
  }

  authzGetTestInfo(): Promise<AuthzTestInfo> {
    return this.wsTransport().invoke('authz_get_test_info')
  }
}
