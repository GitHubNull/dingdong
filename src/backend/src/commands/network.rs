use std::sync::Arc;

use tauri::{Emitter, State};

use crate::dto::{
    CredentialReplyInput, NetworkConfigDto, NetworkSaveResultDto, SeenCertDetailDto,
    SeenCertSummaryDto,
};
use crate::events;
use crate::network::runtime::{section_needs_restart, NetworkRuntime};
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
        &app,
        app_state,
        "connections",
        previous,
        candidate,
        move || app_state.network.store().update_connections(connections),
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
    save_with_apply(&app, app_state, "http", previous, candidate, move || {
        app_state.network.store().update_http(http)
    })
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
    save_with_apply(&app, app_state, "tls", previous, candidate, move || {
        app_state.network.store().update_tls(tls)
    })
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
    save_with_apply(&app, app_state, "dns", previous, candidate, move || {
        app_state.network.store().update_dns(dns)
    })
    .await
}

/// 保存编排：dry-run 构建运行时 → 影响连接器且代理运行中则试启（失败回滚旧运行时并重启）
/// → 落盘（失败同样回滚）→ 刷新运行时、重建重放客户端、广播 configChanged。
async fn save_with_apply<F>(
    app: &tauri::AppHandle,
    state: &AppState,
    section: &'static str,
    previous: NetworkSettings,
    candidate: NetworkSettings,
    persist: F,
) -> Result<NetworkSaveResultDto, String>
where
    F: FnOnce() -> Result<NetworkSettings, String>,
{
    let candidate_runtime = Arc::new(NetworkRuntime::build(&candidate)?);
    let affected = section_needs_restart(section, &previous, &candidate);
    let previous_runtime = state.network.snapshot();
    let running = state.proxy.is_running().await;
    let mut restarted = false;

    if affected && running {
        state.network.set_runtime(Arc::clone(&candidate_runtime));
        if let Err(error) = state.proxy.apply_network_restart().await {
            state.network.set_runtime(Arc::clone(&previous_runtime));
            return Err(match state.proxy.apply_network_restart().await {
                Ok(()) => format!("新网络配置启动失败，已恢复原监听: {error}"),
                Err(rollback_error) => format!(
                    "新网络配置启动失败且原监听恢复失败: {error}; 回滚错误: {rollback_error}"
                ),
            });
        }
        restarted = true;
    }

    let saved = match persist() {
        Ok(saved) => saved,
        Err(error) => {
            if restarted {
                state.network.set_runtime(Arc::clone(&previous_runtime));
                if let Err(rollback_error) = state.proxy.apply_network_restart().await {
                    return Err(format!(
                        "保存网络配置失败且原监听恢复失败: {error}; 回滚错误: {rollback_error}"
                    ));
                }
                return Err(format!("保存网络配置失败，已恢复原监听: {error}"));
            }
            return Err(format!("保存网络配置失败: {error}"));
        }
    };

    state.network.refresh_runtime()?;
    state
        .replay
        .rebuild_client()
        .map_err(|error| format!("网络配置已保存，但重放客户端重建失败: {error}"))?;
    let payload = serde_json::json!({ "section": section, "restarted": restarted });
    if let Err(error) = app.emit(events::NETWORK_CONFIG_CHANGED, payload) {
        tracing::warn!(%error, "failed to emit network config changed event");
    }
    Ok(NetworkSaveResultDto {
        config: saved,
        restarted,
    })
}
