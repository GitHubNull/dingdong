use serde_json::Value;
use tauri::State;

use crate::dto::ReplayRecordDto;
use crate::state::AppState;

#[tauri::command]
pub async fn replay_request(
    state: State<'_, AppState>,
    request_data: Value,
) -> Result<Value, String> {
    state.replay.replay(request_data).await
}

#[tauri::command]
pub async fn get_replay_history(
    state: State<'_, AppState>,
    limit: i64,
    offset: i64,
) -> Result<Vec<ReplayRecordDto>, String> {
    state.replay.history(limit, offset).await
}
