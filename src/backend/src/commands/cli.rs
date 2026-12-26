//! CLI 接入设置命令：读取/保存设置、生成与读取远程访问 token（仅本地 Tauri 可用）。

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::settings::CliSettings;
use crate::state::AppState;
use crate::web_debug::CliRuntimeSnapshot;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CliSettingsInput {
    pub enabled: bool,
    pub listen_host: String,
    pub listen_port: u16,
    pub remote_enabled: bool,
}

impl Default for CliSettingsInput {
    fn default() -> Self {
        Self {
            enabled: true,
            listen_host: "127.0.0.1".to_string(),
            listen_port: 1421,
            remote_enabled: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliSettingsView {
    pub enabled: bool,
    pub listen_host: String,
    pub listen_port: u16,
    pub remote_enabled: bool,
    pub token_set: bool,
    pub token_masked: String,
    pub runtime: CliRuntimeSnapshot,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateCliTokenResult {
    pub token: String,
    pub settings: CliSettingsView,
}

pub(crate) fn build_view(state: &AppState) -> CliSettingsView {
    let settings = state.cli_settings.snapshot();
    let runtime = state.cli_runtime.snapshot();
    let token_set = !settings.remote_token.trim().is_empty();
    let token_masked = settings.token_masked();
    CliSettingsView {
        enabled: settings.enabled.unwrap_or(runtime.enabled),
        listen_host: settings.listen_host,
        listen_port: settings.listen_port,
        remote_enabled: settings.remote_enabled,
        token_set,
        token_masked,
        runtime,
    }
}

/// 把设置页输入转换为完整 CliSettings（保留当前 token/version）。
pub(crate) fn next_settings_from_input(state: &AppState, input: CliSettingsInput) -> CliSettings {
    let current = state.cli_settings.snapshot();
    CliSettings {
        version: current.version,
        enabled: Some(input.enabled),
        listen_host: input.listen_host,
        listen_port: input.listen_port,
        remote_enabled: input.remote_enabled,
        remote_token: current.remote_token,
    }
}

#[tauri::command]
pub fn get_cli_settings(state: State<'_, AppState>) -> CliSettingsView {
    build_view(&state)
}

#[tauri::command]
pub fn get_cli_token(state: State<'_, AppState>) -> String {
    state.cli_settings.snapshot().remote_token
}

#[tauri::command]
pub async fn save_cli_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: CliSettingsInput,
) -> Result<CliSettingsView, String> {
    let next = next_settings_from_input(&state, settings);
    state.cli_runtime.update_settings(app, next).await?;
    Ok(build_view(&state))
}

#[tauri::command]
pub async fn generate_cli_token(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<GenerateCliTokenResult, String> {
    let (token, _) = state.cli_runtime.rotate_token(app).await?;
    Ok(GenerateCliTokenResult {
        token,
        settings: build_view(&state),
    })
}
