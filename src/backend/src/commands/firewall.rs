use tauri::State;

use crate::firewall::{self, FirewallStatus};
use crate::state::AppState;

#[tauri::command]
pub async fn get_firewall_status(state: State<'_, AppState>) -> Result<FirewallStatus, String> {
    Ok(firewall::status(&state.config_dir).await)
}

#[tauri::command]
pub async fn ensure_firewall_rule(
    state: State<'_, AppState>,
    auto: bool,
) -> Result<FirewallStatus, String> {
    firewall::ensure(&state.config_dir, auto).await
}
