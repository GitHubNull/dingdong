use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};
use tauri::State;

use crate::intercept::InterceptRule;
use crate::plugin::{HookKind, WireHook};
use crate::proxy::encode_for_intercept;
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
    body_decoded: Option<bool>,
) -> Result<Value, String> {
    if body_decoded == Some(true) {
        let Some((view, modified)) = state.intercept.peek(&request_id) else {
            return Err(format!("intercepted request {request_id} not found"));
        };
        let plaintext = modified.as_ref().and_then(|request| request.body.clone());
        if let Some(plaintext) = plaintext {
            if !state.plugins.has_hook(HookKind::Encode, None) {
                return Err(
                    "请求正文已被解码为明文，但没有启用的 encode 插件可以加密回去；已拒绝放行"
                        .to_string(),
                );
            }
            let hook = encode_for_intercept(&view, modified.as_ref(), plaintext.as_bytes());
            let result = state
                .plugins
                .run_request_chain(HookKind::Encode, WireHook::EncodeRequest, None, hook, true)
                .await;
            if let Some(error) = result.errors.first() {
                return Err(format!("插件加密失败，请求保留在拦截队列: {error}"));
            }
            state
                .intercept
                .update_modified_body_base64(&request_id, STANDARD.encode(&result.value.body))?;
        }
    }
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
    state
        .intercept
        .set_rules(rules.clone())
        .map_err(|error| format!("保存拦截规则失败: {error}"))?;
    Ok(json!({ "success": true, "rules": rules }))
}
