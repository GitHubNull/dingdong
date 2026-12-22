use serde_json::json;
use tauri::State;

use crate::dto::{WsFrameDetailDto, WsFrameDto, WsFrameFeedPageDto, WsSessionDto, WsStatsDto};
use crate::state::AppState;

#[tauri::command]
pub async fn get_websocket_sessions(
    state: State<'_, AppState>,
    limit: i64,
    offset: i64,
) -> Result<Vec<WsSessionDto>, String> {
    state.db.list_websocket_sessions(limit, offset).await
}

#[tauri::command]
pub async fn get_websocket_frames(
    state: State<'_, AppState>,
    session_id: i64,
    direction: Option<String>,
    frame_type: Option<String>,
    limit: i64,
    offset: i64,
) -> Result<Vec<WsFrameDto>, String> {
    state
        .db
        .list_websocket_frames(session_id, direction, frame_type, limit, offset)
        .await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn list_websocket_frame_feed(
    state: State<'_, AppState>,
    direction: Option<String>,
    frame_type: Option<String>,
    session_id: Option<i64>,
    search: Option<String>,
    sort: Option<String>,
    order: Option<String>,
    limit: i64,
    offset: i64,
) -> Result<WsFrameFeedPageDto, String> {
    state
        .db
        .list_websocket_frame_feed(
            direction, frame_type, session_id, search, sort, order, limit, offset,
        )
        .await
}

#[tauri::command]
pub async fn get_websocket_frame(
    state: State<'_, AppState>,
    id: i64,
) -> Result<Option<WsFrameDetailDto>, String> {
    state.db.get_websocket_frame(id).await
}

#[tauri::command]
pub async fn get_websocket_stats(state: State<'_, AppState>) -> Result<WsStatsDto, String> {
    state.db.websocket_stats().await
}

#[tauri::command]
pub async fn clear_websocket_history(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    state.db.clear_websocket().await?;
    Ok(json!({ "success": true }))
}
