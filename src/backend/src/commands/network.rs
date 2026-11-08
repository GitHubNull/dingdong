use tauri::State;

use crate::dto::{NetworkConfigDto, NetworkSaveResultDto};
use crate::network::settings::{ConnectionsSection, DnsSection, HttpSection, TlsSection};
use crate::network::validate::ensure_client_cert_files_exist;
use crate::state::AppState;

#[tauri::command]
pub fn get_network_config(state: State<'_, AppState>) -> NetworkConfigDto {
    let config = state.network.snapshot();
    let client_cert_load_errors = config
        .tls
        .client_certificates
        .iter()
        .map(|_| None)
        .collect();
    NetworkConfigDto {
        config,
        client_cert_load_errors,
    }
}

#[tauri::command]
pub fn save_network_connections(
    state: State<'_, AppState>,
    connections: ConnectionsSection,
) -> Result<NetworkSaveResultDto, String> {
    let config = state.network.update_connections(connections)?;
    Ok(NetworkSaveResultDto {
        config,
        restarted: false,
    })
}

#[tauri::command]
pub fn save_network_http(
    state: State<'_, AppState>,
    http: HttpSection,
) -> Result<NetworkSaveResultDto, String> {
    let config = state.network.update_http(http)?;
    Ok(NetworkSaveResultDto {
        config,
        restarted: false,
    })
}

#[tauri::command]
pub fn save_network_tls(
    state: State<'_, AppState>,
    tls: TlsSection,
) -> Result<NetworkSaveResultDto, String> {
    ensure_client_cert_files_exist(&tls)?;
    let config = state.network.update_tls(tls)?;
    Ok(NetworkSaveResultDto {
        config,
        restarted: false,
    })
}

#[tauri::command]
pub fn save_network_dns(
    state: State<'_, AppState>,
    dns: DnsSection,
) -> Result<NetworkSaveResultDto, String> {
    let config = state.network.update_dns(dns)?;
    Ok(NetworkSaveResultDto {
        config,
        restarted: false,
    })
}
