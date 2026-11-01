use tauri::State;

use crate::filter_script::{FilterScript, ScriptLibraryStore};
use crate::state::AppState;

#[tauri::command]
pub fn get_filter_script_library(state: State<'_, AppState>) -> Result<Vec<FilterScript>, String> {
    Ok(state.scripts.list())
}

#[tauri::command]
pub fn upsert_filter_script(
    state: State<'_, AppState>,
    script: FilterScript,
) -> Result<FilterScript, String> {
    state.scripts.upsert(script)
}

#[tauri::command]
pub fn set_filter_script_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<Vec<FilterScript>, String> {
    state.scripts.set_enabled(&id, enabled)
}

#[tauri::command]
pub fn delete_filter_script(state: State<'_, AppState>, id: String) -> Result<bool, String> {
    state.scripts.delete(&id)
}

#[tauri::command]
pub fn load_filter_script_file(path: String) -> Result<FilterScript, String> {
    ScriptLibraryStore::load_file(path)
}
