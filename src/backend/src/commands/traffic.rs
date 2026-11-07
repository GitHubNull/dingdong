use tauri::State;

use crate::dto::TrafficPageDto;
use crate::state::AppState;
use crate::traffic::TrafficConfig;

#[tauri::command]
pub fn get_traffic_config(state: State<'_, AppState>) -> TrafficConfig {
    state.traffic.config()
}

#[tauri::command]
pub fn save_traffic_config(
    state: State<'_, AppState>,
    config: TrafficConfig,
) -> Result<TrafficConfig, String> {
    state.traffic.save_config(config)
}

#[tauri::command]
pub fn set_traffic_recording(
    state: State<'_, AppState>,
    recording: bool,
) -> Result<TrafficConfig, String> {
    state.traffic.set_recording(recording)
}

#[tauri::command]
pub async fn get_traffic_requests(
    state: State<'_, AppState>,
    before_id: Option<i64>,
    limit: Option<i64>,
) -> Result<TrafficPageDto, String> {
    let (items, total, has_more) = state
        .db
        .list_traffic_requests(before_id, limit.unwrap_or(200))
        .await?;
    Ok(TrafficPageDto {
        items,
        total,
        has_more,
    })
}

#[tauri::command]
pub async fn remove_traffic_entries(
    state: State<'_, AppState>,
    ids: Vec<i64>,
) -> Result<i64, String> {
    state.db.remove_traffic_entries(ids).await
}

#[tauri::command]
pub async fn clear_traffic(state: State<'_, AppState>) -> Result<i64, String> {
    state.db.clear_traffic().await
}
