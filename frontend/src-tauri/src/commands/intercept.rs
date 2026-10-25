use serde_json::{json, Value};
use tauri::State;

use crate::intercept::InterceptRule;
use crate::state::AppState;

#[tauri::command]
pub async fn enable_intercept(state: State<'_, AppState>) -> Result<Value, String> {
    state.intercept.set_enabled(true);
    Ok(json!({
        "success": true,
        "enabled": true,
        "message": "Intercept enabled successfully",
    }))
}

#[tauri::command]
pub async fn disable_intercept(state: State<'_, AppState>) -> Result<Value, String> {
    state.intercept.set_enabled(false);
    Ok(json!({
        "success": true,
        "enabled": false,
        "message": "Intercept disabled successfully",
    }))
}

#[tauri::command]
pub async fn get_intercept_status(state: State<'_, AppState>) -> Result<Value, String> {
    Ok(json!({ "enabled": state.intercept.is_enabled() }))
}

#[tauri::command]
pub async fn get_intercept_queue(
    state: State<'_, AppState>,
) -> Result<Vec<crate::intercept::InterceptView>, String> {
    Ok(state.intercept.queue())
}

#[tauri::command]
pub async fn forward_intercepted_request(
    state: State<'_, AppState>,
    request_id: String,
) -> Result<Value, String> {
    state.intercept.forward(&request_id)?;
    Ok(json!({
        "success": true,
        "requestId": request_id,
        "action": "forwarded",
    }))
}

#[tauri::command]
pub async fn drop_intercepted_request(
    state: State<'_, AppState>,
    request_id: String,
) -> Result<Value, String> {
    state.intercept.drop_request(&request_id)?;
    Ok(json!({
        "success": true,
        "requestId": request_id,
        "action": "dropped",
    }))
}

#[tauri::command]
pub async fn modify_intercepted_request(
    state: State<'_, AppState>,
    request_id: String,
    modifications: Value,
) -> Result<Value, String> {
    state.intercept.modify(&request_id, modifications)?;
    Ok(json!({
        "success": true,
        "requestId": request_id,
        "action": "modified",
    }))
}

#[tauri::command]
pub async fn get_intercept_rules(state: State<'_, AppState>) -> Result<Vec<InterceptRule>, String> {
    Ok(state.intercept.rules())
}

#[tauri::command]
pub async fn set_intercept_rules(
    state: State<'_, AppState>,
    rules: Vec<InterceptRule>,
) -> Result<Value, String> {
    state.intercept.set_rules(rules.clone());
    Ok(json!({ "success": true, "rules": rules }))
}
