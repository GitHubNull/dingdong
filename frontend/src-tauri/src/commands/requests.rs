use serde_json::json;
use tauri::State;

use crate::dto::{RequestDto, RequestWithResponse, Statistics};
use crate::state::AppState;

#[tauri::command]
pub async fn get_requests(
    state: State<'_, AppState>,
    limit: i64,
    offset: i64,
) -> Result<Vec<RequestDto>, String> {
    state.db.get_requests(limit, offset).await
}

#[tauri::command]
pub async fn get_request(
    state: State<'_, AppState>,
    id: i64,
) -> Result<Option<RequestWithResponse>, String> {
    let Some(mut detail) = state.db.get_request(id).await? else {
        return Ok(None);
    };
    state.plugins.decode_detail(&mut detail).await;
    Ok(Some(detail))
}

#[tauri::command]
pub async fn delete_request(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.db.delete_request(id).await
}

#[tauri::command]
pub async fn delete_requests(
    state: State<'_, AppState>,
    ids: Vec<i64>,
) -> Result<serde_json::Value, String> {
    let deleted_count = state.db.delete_requests(ids).await?;
    Ok(json!({
        "success": true,
        "deletedCount": deleted_count,
    }))
}

#[tauri::command]
pub async fn clear_requests(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    state.db.clear_requests().await?;
    Ok(json!({
        "success": true,
        "message": "All requests cleared successfully",
    }))
}

#[tauri::command]
pub async fn get_request_count(state: State<'_, AppState>) -> Result<i64, String> {
    state.db.request_count().await
}

#[tauri::command]
pub async fn update_request_metadata(
    state: State<'_, AppState>,
    id: i64,
    note: Option<String>,
    color: Option<String>,
) -> Result<serde_json::Value, String> {
    state.db.update_metadata(id, note, color).await?;
    Ok(json!({ "success": true }))
}

#[tauri::command]
pub async fn get_statistics(state: State<'_, AppState>) -> Result<Statistics, String> {
    let mut statistics = state.db.statistics().await?;
    let proxy = state.proxy.status().await;
    statistics.proxy_running = proxy.running;
    statistics.proxy_port = proxy.port;
    Ok(statistics)
}
