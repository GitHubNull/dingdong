use tauri::State;

use crate::authz::{
    AuthzConfig, AuthzResultDetailDto, AuthzResultListItemDto, AuthzResultRowDto, AuthzRunDto,
    AuthzStartParams, AuthzTargetDetailDto, AuthzTargetDto, AuthzTargetInput, JudgmentRule,
};
use crate::state::AppState;

#[tauri::command]
pub async fn authz_list_targets(state: State<'_, AppState>) -> Result<Vec<AuthzTargetDto>, String> {
    state.authz.list_targets().await
}

#[tauri::command]
pub async fn authz_get_target(
    state: State<'_, AppState>,
    id: i64,
) -> Result<Option<AuthzTargetDetailDto>, String> {
    state.authz.get_target(id).await
}

#[tauri::command]
pub async fn authz_list_all_results(
    state: State<'_, AppState>,
    target_id: Option<i64>,
    limit: Option<i64>,
) -> Result<Vec<AuthzResultListItemDto>, String> {
    state
        .authz
        .list_all_results(target_id, limit.unwrap_or(5000))
        .await
}

#[tauri::command]
pub async fn authz_clear_runs(state: State<'_, AppState>) -> Result<(), String> {
    state.authz.clear_runs().await
}

#[tauri::command]
pub async fn authz_save_target(
    state: State<'_, AppState>,
    target: AuthzTargetInput,
) -> Result<i64, String> {
    state.authz.save_target(target).await
}

#[tauri::command]
pub async fn authz_delete_target(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_target(id).await
}

#[tauri::command]
pub async fn authz_list_rules(state: State<'_, AppState>) -> Result<Vec<JudgmentRule>, String> {
    state.authz.list_rules().await
}

#[tauri::command]
pub async fn authz_save_rule(
    state: State<'_, AppState>,
    rule: JudgmentRule,
) -> Result<i64, String> {
    state.authz.save_rule(rule).await
}

#[tauri::command]
pub async fn authz_delete_rule(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_rule(id).await
}

#[tauri::command]
pub async fn authz_get_config(state: State<'_, AppState>) -> Result<AuthzConfig, String> {
    state.authz.get_config().await
}

#[tauri::command]
pub async fn authz_save_config(
    state: State<'_, AppState>,
    config: AuthzConfig,
) -> Result<(), String> {
    state.authz.save_config(config).await
}

#[tauri::command]
pub async fn authz_start_run(
    state: State<'_, AppState>,
    params: AuthzStartParams,
) -> Result<i64, String> {
    state.authz.start_run(params).await
}

#[tauri::command]
pub async fn authz_cancel_run(state: State<'_, AppState>, run_id: i64) -> Result<(), String> {
    state.authz.cancel_run(run_id).await
}

#[tauri::command]
pub async fn authz_list_runs(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> Result<Vec<AuthzRunDto>, String> {
    state.authz.list_runs(limit.unwrap_or(100)).await
}

#[tauri::command]
pub async fn authz_list_results(
    state: State<'_, AppState>,
    run_id: i64,
) -> Result<Vec<AuthzResultRowDto>, String> {
    state.authz.list_results(run_id).await
}

#[tauri::command]
pub async fn authz_get_result_detail(
    state: State<'_, AppState>,
    id: i64,
) -> Result<Option<AuthzResultDetailDto>, String> {
    state.authz.get_result_detail(id).await
}

#[tauri::command]
pub async fn authz_delete_run(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.authz.delete_run(id).await
}
