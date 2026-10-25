use tauri::State;

use crate::dto::{CertInfo, InstallResult};
use crate::state::AppState;

#[tauri::command]
pub async fn get_ca_certificate_info(state: State<'_, AppState>) -> Result<CertInfo, String> {
    Ok(state.cert.info().clone())
}

#[tauri::command]
pub async fn install_ca_certificate(state: State<'_, AppState>) -> Result<InstallResult, String> {
    let cert = state.cert.clone();
    tokio::task::spawn_blocking(move || cert.install())
        .await
        .map_err(|error| error.to_string())
}
