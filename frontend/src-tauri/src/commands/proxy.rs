use serde_json::json;
use tauri::State;

use crate::state::AppState;

#[tauri::command]
pub async fn start_proxy(
    state: State<'_, AppState>,
    port: u16,
) -> Result<serde_json::Value, String> {
    let actual_port = state.proxy.start(port).await?;
    Ok(json!({
        "success": true,
        "port": actual_port,
        "message": "Proxy started successfully",
    }))
}

#[tauri::command]
pub async fn stop_proxy(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    state.proxy.stop().await?;
    Ok(json!({
        "success": true,
        "message": "Proxy stopped successfully",
    }))
}

#[tauri::command]
pub async fn get_proxy_status(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let status = state.proxy.status().await;
    let capture_count = state.db.request_count().await.unwrap_or(0);
    Ok(json!({
        "running": status.running,
        "port": status.port,
        "startTime": status.started_at,
        "captureCount": capture_count,
    }))
}

#[tauri::command]
pub async fn restart_proxy(
    state: State<'_, AppState>,
    port: u16,
) -> Result<serde_json::Value, String> {
    let actual_port = state.proxy.restart(port).await?;
    Ok(json!({
        "success": true,
        "port": actual_port,
        "message": "Proxy restarted successfully",
    }))
}
