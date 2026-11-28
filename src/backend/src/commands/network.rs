use tauri::{Emitter, State};

use crate::dto::{
    CredentialReplyInput, NetworkConfigDto, NetworkSaveResultDto, SeenCertDetailDto,
    SeenCertSummaryDto,
};
use crate::network::apply::apply_network_save;
use crate::network::settings::{
    ConnectionsSection, DnsSection, HttpSection, NetworkSettings, TlsSection,
};
use crate::network::tls::client_cert_status;
use crate::network::validate::ensure_client_cert_files_exist;
use crate::state::AppState;

#[tauri::command]
pub fn get_network_config(state: State<'_, AppState>) -> NetworkConfigDto {
    let config = state.network.store().snapshot();
    let client_cert_statuses = config
        .tls
        .client_certificates
        .iter()
        .map(client_cert_status)
        .collect();
    NetworkConfigDto {
        config,
        client_cert_statuses,
    }
}

#[tauri::command]
pub fn respond_network_credentials(
    state: State<'_, AppState>,
    challenge_id: String,
    reply: Option<CredentialReplyInput>,
) -> Result<(), String> {
    state
        .network
        .auth()
        .respond_credentials(&challenge_id, reply.map(Into::into))
}

#[tauri::command]
pub fn get_seen_server_certificates(state: State<'_, AppState>) -> Vec<SeenCertSummaryDto> {
    state.network.snapshot().tls.seen().list()
}

#[tauri::command]
pub fn get_seen_server_certificate(
    state: State<'_, AppState>,
    id: String,
) -> Result<SeenCertDetailDto, String> {
    state
        .network
        .snapshot()
        .tls
        .seen()
        .detail(&id)
        .ok_or_else(|| format!("未找到服务器证书: {id}"))
}

#[tauri::command]
pub async fn save_network_connections(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    connections: ConnectionsSection,
) -> Result<NetworkSaveResultDto, String> {
    let app_state: &AppState = &state;
    let previous = app_state.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.connections = connections.clone();
    save_with_apply(
        app_state,
        "connections",
        previous,
        candidate,
        move || app_state.network.store().update_connections(connections),
        emit_config_changed(&app),
    )
    .await
}

#[tauri::command]
pub async fn save_network_http(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    http: HttpSection,
) -> Result<NetworkSaveResultDto, String> {
    let app_state: &AppState = &state;
    let previous = app_state.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.http = http.clone();
    save_with_apply(
        app_state,
        "http",
        previous,
        candidate,
        move || app_state.network.store().update_http(http),
        emit_config_changed(&app),
    )
    .await
}

#[tauri::command]
pub async fn save_network_tls(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    tls: TlsSection,
) -> Result<NetworkSaveResultDto, String> {
    let app_state: &AppState = &state;
    ensure_client_cert_files_exist(&tls)?;
    let previous = app_state.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.tls = tls.clone();
    save_with_apply(
        app_state,
        "tls",
        previous,
        candidate,
        move || app_state.network.store().update_tls(tls),
        emit_config_changed(&app),
    )
    .await
}

#[tauri::command]
pub async fn save_network_dns(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    dns: DnsSection,
) -> Result<NetworkSaveResultDto, String> {
    let app_state: &AppState = &state;
    let previous = app_state.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.dns = dns.clone();
    save_with_apply(
        app_state,
        "dns",
        previous,
        candidate,
        move || app_state.network.store().update_dns(dns),
        emit_config_changed(&app),
    )
    .await
}

fn emit_config_changed(app: &tauri::AppHandle) -> impl Fn(&'static str, serde_json::Value) {
    let app = app.clone();
    move |event, payload| {
        if let Err(error) = app.emit(event, payload) {
            tracing::warn!(%error, "failed to emit event");
        }
    }
}

/// 保存编排：dry-run 构建运行时 → 影响连接器且代理运行中则试启（失败回滚旧运行时并重启）
/// → 落盘（失败同样回滚）→ 刷新运行时、重建重放客户端、广播 configChanged。
async fn save_with_apply<F, E>(
    state: &AppState,
    section: &'static str,
    previous: NetworkSettings,
    candidate: NetworkSettings,
    persist: F,
    emit_event: E,
) -> Result<NetworkSaveResultDto, String>
where
    F: FnOnce() -> Result<NetworkSettings, String>,
    E: Fn(&'static str, serde_json::Value),
{
    apply_network_save(
        &state.network,
        &state.proxy,
        &state.replay,
        section,
        previous,
        candidate,
        persist,
        emit_event,
    )
    .await
}

#[cfg(test)]
#[path = "network_tests.rs"]
mod tests;
