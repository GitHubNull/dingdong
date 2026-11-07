use tauri::State;

use crate::dto::IntruderRunConfig;
use crate::state::AppState;

#[tauri::command]
pub async fn intruder_run(
    state: State<'_, AppState>,
    config: IntruderRunConfig,
) -> Result<(), String> {
    state.intruder.run(config)
}

#[tauri::command]
pub async fn intruder_pause(state: State<'_, AppState>, attack_id: String) -> Result<(), String> {
    state.intruder.pause(&attack_id)
}

#[tauri::command]
pub async fn intruder_resume(state: State<'_, AppState>, attack_id: String) -> Result<(), String> {
    state.intruder.resume(&attack_id)
}

#[tauri::command]
pub async fn intruder_stop(state: State<'_, AppState>, attack_id: String) -> Result<(), String> {
    state.intruder.stop(&attack_id)
}
