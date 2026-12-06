//! 权限测试扩展命令：Scope / 去重 / API 规则 / 测试信息 / YAML 导入导出 / 报告 / 批量建目标。

use tauri::State;

use crate::authz::api_rule::ApiRule;
use crate::authz::batch::AuthzBatchResult;
use crate::authz::dedup::DedupConfig;
use crate::authz::report::AuthzReportOutput;
use crate::authz::scope::AuthzScopeEntry;
use crate::authz::yaml_service::AuthzImportResult;
use crate::authz::AuthzTestInfo;
use crate::state::AppState;

// ---------- Scope ----------

#[tauri::command]
pub async fn authz_list_scope_entries(
    state: State<'_, AppState>,
) -> Result<Vec<AuthzScopeEntry>, String> {
    state.authz.list_scope_entries().await
}

#[tauri::command]
pub async fn authz_save_scope_entry(
    state: State<'_, AppState>,
    entry: AuthzScopeEntry,
) -> Result<i64, String> {
    state.authz.save_scope_entry(entry).await
}

#[tauri::command]
pub async fn authz_delete_scope_entry(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_scope_entry(id).await
}

/// 自动化测试状态：{ enabled, processedCount }。
#[tauri::command]
pub async fn authz_get_auto_state(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let (enabled, processed_count) = state.authz.auto_state();
    Ok(serde_json::json!({
        "enabled": enabled,
        "processedCount": processed_count,
    }))
}

#[tauri::command]
pub async fn authz_clear_dedup_keys(state: State<'_, AppState>) -> Result<(), String> {
    state.authz.clear_dedup_keys();
    Ok(())
}

#[tauri::command]
pub async fn authz_export_scope_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.authz.export_scope_yaml().await
}

#[tauri::command]
pub async fn authz_import_scope_yaml(
    state: State<'_, AppState>,
    yaml: String,
    mode: String,
) -> Result<AuthzImportResult, String> {
    state.authz.import_scope_yaml(&yaml, &mode).await
}

// ---------- 去重配置 ----------

#[tauri::command]
pub async fn authz_list_dedup_configs(
    state: State<'_, AppState>,
) -> Result<Vec<DedupConfig>, String> {
    state.authz.list_dedup_configs().await
}

#[tauri::command]
pub async fn authz_save_dedup_config(
    state: State<'_, AppState>,
    config: DedupConfig,
) -> Result<i64, String> {
    state.authz.save_dedup_config(config).await
}

#[tauri::command]
pub async fn authz_delete_dedup_config(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_dedup_config(id).await
}

#[tauri::command]
pub async fn authz_export_dedup_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.authz.export_dedup_yaml().await
}

#[tauri::command]
pub async fn authz_import_dedup_yaml(
    state: State<'_, AppState>,
    yaml: String,
    mode: String,
) -> Result<AuthzImportResult, String> {
    state.authz.import_dedup_yaml(&yaml, &mode).await
}

// ---------- API 提取规则 ----------

#[tauri::command]
pub async fn authz_list_api_rules(state: State<'_, AppState>) -> Result<Vec<ApiRule>, String> {
    state.authz.list_api_rules().await
}

#[tauri::command]
pub async fn authz_save_api_rule(state: State<'_, AppState>, rule: ApiRule) -> Result<i64, String> {
    state.authz.save_api_rule(rule).await
}

#[tauri::command]
pub async fn authz_delete_api_rule(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_api_rule(id).await
}

/// 规则试算：对样本执行单条规则提取，返回提取结果（空串=未命中）。
#[tauri::command]
pub fn authz_test_api_rule(
    state: State<'_, AppState>,
    rule: ApiRule,
    path: String,
    query: String,
    headers: String,
    body: String,
    content_type: String,
) -> Result<String, String> {
    state
        .authz
        .test_api_rule(&rule, &path, &query, &headers, &body, &content_type)
}

#[tauri::command]
pub async fn authz_export_api_rules_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.authz.export_api_rules_yaml().await
}

#[tauri::command]
pub async fn authz_import_api_rules_yaml(
    state: State<'_, AppState>,
    yaml: String,
    mode: String,
) -> Result<AuthzImportResult, String> {
    state.authz.import_api_rules_yaml(&yaml, &mode).await
}

/// 重新提取：用当前规则重算全部目标的 API 标识，返回更新数。
#[tauri::command]
pub async fn authz_reextract_targets(state: State<'_, AppState>) -> Result<i64, String> {
    state.authz.reextract_targets().await
}

// ---------- 规则组 YAML ----------

#[tauri::command]
pub async fn authz_export_rules_yaml(state: State<'_, AppState>) -> Result<String, String> {
    state.authz.export_rules_yaml().await
}

#[tauri::command]
pub async fn authz_import_rules_yaml(
    state: State<'_, AppState>,
    yaml: String,
    mode: String,
) -> Result<AuthzImportResult, String> {
    state.authz.import_rules_yaml(&yaml, &mode).await
}

// ---------- 测试信息 ----------

#[tauri::command]
pub async fn authz_get_test_info(state: State<'_, AppState>) -> Result<AuthzTestInfo, String> {
    state.authz.get_test_info().await
}

#[tauri::command]
pub async fn authz_save_test_info(
    state: State<'_, AppState>,
    info: AuthzTestInfo,
) -> Result<(), String> {
    state.authz.save_test_info(info).await
}

#[tauri::command]
pub async fn authz_clear_test_info(state: State<'_, AppState>) -> Result<(), String> {
    state.authz.clear_test_info().await
}

// ---------- 报告 ----------

/// 生成报告内容（format: html|md；run_id 缺省=每个目标最近一次运行）。
#[tauri::command]
pub async fn authz_export_report(
    state: State<'_, AppState>,
    format: String,
    run_id: Option<i64>,
) -> Result<AuthzReportOutput, String> {
    state.authz.export_report(&format, run_id).await
}

// ---------- 批量建目标 ----------

#[tauri::command]
pub async fn authz_create_targets(
    state: State<'_, AppState>,
    request_ids: Vec<i64>,
) -> Result<AuthzBatchResult, String> {
    state.authz.create_targets_from_requests(request_ids).await
}
