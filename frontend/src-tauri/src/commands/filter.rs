use tauri::State;

use crate::filter::{FilterRequestConfig, FilterResult};
use crate::state::AppState;

#[tauri::command]
pub async fn filter_requests(
    state: State<'_, AppState>,
    operation_id: String,
    ids: Vec<i64>,
    config: FilterRequestConfig,
) -> Result<FilterResult, String> {
    state.filter.filter(operation_id, ids, config).await
}

#[tauri::command]
pub fn cancel_request_filter(
    state: State<'_, AppState>,
    operation_id: String,
) -> Result<(), String> {
    state.filter.cancel(&operation_id);
    Ok(())
}
