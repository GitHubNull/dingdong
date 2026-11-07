use serde_json::json;
use tauri::State;

use crate::proxy::{ListenerInput, ProxyRuntimeStatus};
use crate::state::AppState;

fn status_json(status: &ProxyRuntimeStatus, capture_count: i64) -> serde_json::Value {
    json!({
        "running": status.running,
        "port": status.port,
        "startTime": status.started_at,
        "captureCount": capture_count,
        "listeners": status.listeners,
    })
}

#[tauri::command]
pub async fn start_proxy(
    state: State<'_, AppState>,
    port: Option<u16>,
) -> Result<serde_json::Value, String> {
    let status = match port {
        Some(port) => state.proxy.start_single(port).await?,
        None => state.proxy.start_from_config().await?,
    };
    let capture_count = state.db.request_count().await.unwrap_or(0);
    let mut payload = status_json(&status, capture_count);
    payload["success"] = json!(true);
    payload["message"] = json!("Proxy started successfully");
    Ok(payload)
}

#[tauri::command]
pub async fn stop_proxy(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    state.proxy.stop().await?;
    let status = state.proxy.status().await;
    let capture_count = state.db.request_count().await.unwrap_or(0);
    let mut payload = status_json(&status, capture_count);
    payload["success"] = json!(true);
    payload["message"] = json!("Proxy stopped successfully");
    Ok(payload)
}

#[tauri::command]
pub async fn get_proxy_status(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let status = state.proxy.status().await;
    let capture_count = state.db.request_count().await.unwrap_or(0);
    Ok(status_json(&status, capture_count))
}

#[tauri::command]
pub async fn restart_proxy(
    state: State<'_, AppState>,
    port: Option<u16>,
) -> Result<serde_json::Value, String> {
    let status = match port {
        Some(port) => state.proxy.restart_single(port).await?,
        None => state.proxy.restart_from_config().await?,
    };
    let capture_count = state.db.request_count().await.unwrap_or(0);
    let mut payload = status_json(&status, capture_count);
    payload["success"] = json!(true);
    payload["message"] = json!("Proxy restarted successfully");
    Ok(payload)
}

#[tauri::command]
pub async fn get_proxy_config(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let config = state.proxy.config();
    Ok(json!({ "listeners": config.listeners }))
}

#[tauri::command]
pub async fn save_proxy_listeners(
    state: State<'_, AppState>,
    listeners: Vec<ListenerInput>,
) -> Result<serde_json::Value, String> {
    let (status, restarted) = state.proxy.save_listeners(listeners).await?;
    let capture_count = state.db.request_count().await.unwrap_or(0);
    let mut payload = status_json(&status, capture_count);
    payload["success"] = json!(true);
    payload["restarted"] = json!(restarted);
    Ok(payload)
}
