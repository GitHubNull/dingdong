use serde::Serialize;
use tauri::State;

use crate::hammer::HammerStartParams;
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HammerTemplateDto {
    pub id: &'static str,
    pub name: &'static str,
    pub script: &'static str,
}

#[tauri::command]
pub fn list_hammer_templates() -> Vec<HammerTemplateDto> {
    crate::hammer::templates::list_templates()
        .iter()
        .map(|template| HammerTemplateDto {
            id: template.id,
            name: template.name,
            script: template.source,
        })
        .collect()
}

#[tauri::command]
pub async fn validate_hammer_script(script_text: String) -> Result<(), String> {
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let cache_dir = std::env::temp_dir().join("dingdong-hammer-validate");
    crate::hammer::build::ensure_binary(&cache_dir, &script_text, &cancel)
        .await
        .map(|_| ())
}

#[tauri::command]
pub async fn start_hammer(
    state: State<'_, AppState>,
    params: HammerStartParams,
) -> Result<(), String> {
    state.hammer.start(params).await
}

#[tauri::command]
pub async fn stop_hammer(state: State<'_, AppState>) -> Result<(), String> {
    state.hammer.stop().await
}

#[tauri::command]
pub async fn hammer_status(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    Ok(serde_json::json!({ "running": state.hammer.is_running().await }))
}
