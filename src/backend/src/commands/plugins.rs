use std::path::Path;

use serde_json::{json, Value};
use tauri::State;

use crate::plugin::{PluginInfo, UiBundle};
use crate::state::AppState;

#[tauri::command]
pub async fn list_plugins(state: State<'_, AppState>) -> Result<Vec<PluginInfo>, String> {
    Ok(state.plugins.list_info())
}

#[tauri::command]
pub async fn add_plugin(state: State<'_, AppState>, path: String) -> Result<PluginInfo, String> {
    state.plugins.add_plugin(Path::new(&path))
}

#[tauri::command]
pub async fn remove_plugin(state: State<'_, AppState>, id: String) -> Result<bool, String> {
    state.plugins.remove_plugin(&id).await
}

#[tauri::command]
pub async fn set_plugin_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<Vec<PluginInfo>, String> {
    state.plugins.set_enabled(&id, enabled).await
}

#[tauri::command]
pub async fn set_plugin_priority(
    state: State<'_, AppState>,
    id: String,
    priority: u32,
) -> Result<Vec<PluginInfo>, String> {
    state.plugins.set_priority(&id, priority)
}

#[tauri::command]
pub async fn reload_plugin(state: State<'_, AppState>, id: String) -> Result<PluginInfo, String> {
    state.plugins.reload_plugin(&id).await
}

#[tauri::command]
pub async fn get_plugin_output(
    state: State<'_, AppState>,
    id: String,
    cursor: Option<u64>,
) -> Result<Value, String> {
    let (entries, next_cursor) = state.plugins.output(&id, cursor);
    Ok(json!({ "entries": entries, "nextCursor": next_cursor }))
}

#[tauri::command]
pub async fn clear_plugin_output(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    state.plugins.clear_output(&id);
    Ok(json!({ "success": true }))
}

#[tauri::command]
pub async fn get_plugin_source(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    let Some(record) = state.plugins.store().get(&id) else {
        return Err(format!("plugin {id} does not exist"));
    };
    let sources = state.plugins.store().read_go_sources(&record)?;
    Ok(json!({
        "manifest": serde_json::to_value(&record.manifest)
            .map_err(|error| format!("failed to encode plugin manifest: {error}"))?,
        "source": sources.entry,
        "files": sources
            .companions
            .iter()
            .map(|(name, source)| json!({ "name": name, "source": source }))
            .collect::<Vec<_>>(),
    }))
}

#[tauri::command]
pub async fn get_plugin_config(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    state.plugins.get_config(&id)
}

#[tauri::command]
pub async fn set_plugin_config(
    state: State<'_, AppState>,
    id: String,
    config: Value,
) -> Result<Value, String> {
    state.plugins.set_config(&id, &config).await?;
    Ok(json!({ "success": true }))
}

#[tauri::command]
pub async fn call_plugin_action(
    state: State<'_, AppState>,
    id: String,
    action: String,
    payload: Option<Value>,
) -> Result<Value, String> {
    state
        .plugins
        .call_action(&id, &action, payload.unwrap_or(Value::Null))
        .await
}

const MAX_UI_LOG_BYTES: usize = 4 * 1024;

#[tauri::command]
pub async fn log_plugin_ui_message(
    state: State<'_, AppState>,
    id: String,
    message: String,
) -> Result<(), String> {
    if state.plugins.store().get(&id).is_none() {
        return Err(format!("plugin {id} does not exist"));
    }
    let mut end = message.len().min(MAX_UI_LOG_BYTES);
    while !message.is_char_boundary(end) {
        end -= 1;
    }
    tracing::info!(target: "plugin_ui", plugin = %id, "{}", &message[..end]);
    Ok(())
}

#[tauri::command]
pub async fn get_plugin_ui(state: State<'_, AppState>, id: String) -> Result<UiBundle, String> {
    state.plugins.ui_bundle(&id).await
}

#[tauri::command]
pub async fn run_plugin_passive(
    state: State<'_, AppState>,
    id: String,
    ids: Vec<i64>,
) -> Result<Value, String> {
    let scope_config = state.scope.snapshot();
    let mut items = Vec::new();
    for chunk in ids.chunks(500) {
        let records = state.db.get_filter_records(chunk.to_vec(), true).await?;
        for record in records {
            let in_scope = state
                .scope_evaluator
                .is_in_scope(&scope_config, &record.url)
                .await
                .unwrap_or(false);
            items.push(crate::filter::to_history_item(&record, in_scope));
        }
    }
    let result = state.plugins.run_passive(&id, &items).await?;
    serde_json::to_value(result).map_err(|error| error.to_string())
}
