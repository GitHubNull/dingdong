use tauri::State;

use crate::dto::{MobilePairingInfo, MobilePairingStatus, ProxyQrPayload};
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

/// 启动局域网配对（生成 6 位随机码并开始 UDP 广播）。
#[tauri::command]
pub async fn mobile_pairing_start(state: State<'_, AppState>) -> Result<MobilePairingInfo, String> {
    state.mobile.start_pairing(&state.proxy).await
}

/// 查询局域网配对状态（手机输入配对码进度/结果）。
#[tauri::command]
pub async fn mobile_pairing_status(
    state: State<'_, AppState>,
) -> Result<MobilePairingStatus, String> {
    Ok(state.mobile.pairing_status().await)
}

/// 停止局域网配对（关闭广播与配对端点，弹窗关闭时调用）。
#[tauri::command]
pub async fn mobile_pairing_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.mobile.stop_pairing();
    Ok(())
}
