use tauri::State;

use crate::dto::{SiteMapHostDto, SiteMapRequestDto};
use crate::state::AppState;

#[tauri::command]
pub async fn list_site_map(state: State<'_, AppState>) -> Result<Vec<SiteMapHostDto>, String> {
    state.db.list_site_map().await
}

#[tauri::command]
pub async fn list_site_map_requests(
    state: State<'_, AppState>,
    host: String,
    path_prefix: Option<String>,
    limit: i64,
) -> Result<Vec<SiteMapRequestDto>, String> {
    state
        .db
        .list_site_map_requests(host, path_prefix, limit)
        .await
}
