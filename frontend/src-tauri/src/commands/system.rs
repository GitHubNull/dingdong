use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

use crate::{dto::SystemInfo, error::AppResult};

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn get_system_info() -> SystemInfo {
    SystemInfo {
        platform: std::env::consts::OS.to_string(),
        build_type: if cfg!(debug_assertions) {
            "debug".to_string()
        } else {
            "release".to_string()
        },
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        memory_usage: "0 MB".to_string(),
        runtime: "0s".to_string(),
        capture_count: 0,
    }
}

#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> AppResult<()> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Only http/https URLs are allowed".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn open_file_dialog(app: AppHandle) -> AppResult<String> {
    let (sender, receiver) = oneshot::channel();
    app.dialog()
        .file()
        .set_title("选择文件")
        .add_filter("JSON 文件", &["json"])
        .add_filter("所有文件", &["*"])
        .pick_file(move |path| {
            let _ = sender.send(path);
        });
    let path = receiver.await.map_err(|error| error.to_string())?;
    Ok(path
        .and_then(|value| value.into_path().ok())
        .map(|value| value.display().to_string())
        .unwrap_or_default())
}

#[tauri::command]
pub async fn save_file_dialog(app: AppHandle, default_filename: String) -> AppResult<String> {
    let (sender, receiver) = oneshot::channel();
    app.dialog()
        .file()
        .set_title("保存文件")
        .set_file_name(default_filename)
        .add_filter("JSON 文件", &["json"])
        .add_filter("文本文件", &["txt"])
        .save_file(move |path| {
            let _ = sender.send(path);
        });
    let path = receiver.await.map_err(|error| error.to_string())?;
    Ok(path
        .and_then(|value| value.into_path().ok())
        .map(|value| value.display().to_string())
        .unwrap_or_default())
}
