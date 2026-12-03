use tauri::State;

use crate::dto::ProxyQrPayload;
use crate::mobile::nickname::NickStyle;
use crate::state::AppState;

#[tauri::command]
pub async fn get_lan_addresses(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    Ok(state.mobile.lan_addresses())
}

#[tauri::command]
pub async fn get_proxy_qr_payload(state: State<'_, AppState>) -> Result<ProxyQrPayload, String> {
    Ok(state.mobile.qr_payload(&state.proxy).await)
}

/// 换一个设备昵称（可选切换风格），返回携带新昵称链接的完整二维码负载。
#[tauri::command]
pub async fn regenerate_mobile_nickname(
    state: State<'_, AppState>,
    style: Option<String>,
) -> Result<ProxyQrPayload, String> {
    let style = match style {
        Some(raw) => Some(NickStyle::parse(&raw)?),
        None => None,
    };
    state.mobile.regenerate_nickname(style)?;
    Ok(state.mobile.qr_payload(&state.proxy).await)
}

#[tauri::command]
pub async fn get_ca_pem(state: State<'_, AppState>) -> Result<String, String> {
    Ok(state.mobile.ca_pem())
}

#[tauri::command]
pub async fn mobile_adb_install_ca(
    state: State<'_, AppState>,
) -> Result<crate::mobile::adb_install::AdbInstallResult, String> {
    Ok(state.mobile.adb_install_ca().await)
}
