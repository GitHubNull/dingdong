use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Deserialize;
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

use crate::{dto::SystemInfo, error::AppResult};

const MAX_BINARY_PAYLOAD: usize = 64 * 1024 * 1024;
const MAX_TEXT_FILE_BYTES: usize = 4 * 1024 * 1024;

#[derive(Debug, Deserialize)]
pub struct FileFilterInput {
    pub name: String,
    pub extensions: Vec<String>,
}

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
pub fn read_clipboard_text(app: AppHandle) -> AppResult<String> {
    app.clipboard()
        .read_text()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn open_file_dialog(
    app: AppHandle,
    filters: Option<Vec<FileFilterInput>>,
) -> AppResult<String> {
    let (sender, receiver) = oneshot::channel();
    let dialog = apply_file_filters(
        app.dialog().file().set_title("选择文件"),
        filters,
        &[("JSON 文件", &["json"]), ("所有文件", &["*"])],
    );
    dialog.pick_file(move |path| {
        let _ = sender.send(path);
    });
    let path = receiver.await.map_err(|error| error.to_string())?;
    Ok(path
        .and_then(|value| value.into_path().ok())
        .map(|value| value.display().to_string())
        .unwrap_or_default())
}

#[tauri::command]
pub async fn save_file_dialog(
    app: AppHandle,
    default_filename: String,
    filters: Option<Vec<FileFilterInput>>,
) -> AppResult<String> {
    let (sender, receiver) = oneshot::channel();
    let dialog = build_save_dialog(app.dialog().file(), default_filename, filters);
    dialog.save_file(move |path| {
        let _ = sender.send(path);
    });
    let path = receiver.await.map_err(|error| error.to_string())?;
    Ok(path
        .and_then(|value| value.into_path().ok())
        .map(|value| value.display().to_string())
        .unwrap_or_default())
}

#[tauri::command]
pub async fn pick_directory(app: AppHandle) -> AppResult<String> {
    let (sender, receiver) = oneshot::channel();
    app.dialog()
        .file()
        .set_title("选择目录")
        .pick_folder(move |path| {
            let _ = sender.send(path);
        });
    let path = receiver.await.map_err(|error| error.to_string())?;
    Ok(path
        .and_then(|value| value.into_path().ok())
        .map(|value| value.display().to_string())
        .unwrap_or_default())
}

fn build_save_dialog<R: tauri::Runtime>(
    dialog: FileDialogBuilder<R>,
    default_filename: String,
    filters: Option<Vec<FileFilterInput>>,
) -> FileDialogBuilder<R> {
    let dialog = dialog.set_title("保存文件").set_file_name(default_filename);
    apply_file_filters(
        dialog,
        filters,
        &[("JSON 文件", &["json"]), ("文本文件", &["txt"])],
    )
}

fn apply_file_filters<R: tauri::Runtime>(
    dialog: FileDialogBuilder<R>,
    filters: Option<Vec<FileFilterInput>>,
    fallback: &[(&str, &[&str])],
) -> FileDialogBuilder<R> {
    match filters {
        Some(filters) if !filters.is_empty() => {
            filters.into_iter().fold(dialog, |dialog, filter| {
                let extensions: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
                dialog.add_filter(filter.name, &extensions)
            })
        }
        _ => fallback.iter().fold(dialog, |dialog, (name, extensions)| {
            dialog.add_filter(*name, extensions)
        }),
    }
}

#[tauri::command]
pub fn read_text_file(path: String) -> AppResult<String> {
    if path.trim().is_empty() {
        return Err("读取路径为空".to_string());
    }
    let bytes = std::fs::read(&path).map_err(|error| format!("读取文件失败: {error}"))?;
    if bytes.len() > MAX_TEXT_FILE_BYTES {
        return Err("文件超过 4MB 上限".to_string());
    }
    Ok(STANDARD.encode(&bytes))
}

#[tauri::command]
pub fn write_binary_file(path: String, data_base64: String) -> AppResult<()> {
    let bytes = decode_base64_payload(&data_base64)?;
    write_bytes(&path, &bytes)
}

fn decode_base64_payload(data: &str) -> AppResult<Vec<u8>> {
    if data.is_empty() {
        return Err("导出数据为空".to_string());
    }
    if data.len() > MAX_BINARY_PAYLOAD / 3 * 4 + 4 {
        return Err("导出数据超过 64MB 上限".to_string());
    }
    STANDARD
        .decode(data)
        .map_err(|error| format!("导出数据解码失败: {error}"))
}

fn write_bytes(path: &str, bytes: &[u8]) -> AppResult<()> {
    if path.trim().is_empty() {
        return Err("保存路径为空".to_string());
    }
    std::fs::write(path, bytes).map_err(|error| format!("写入文件失败: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_valid_base64_payload() {
        let bytes = decode_base64_payload("aGVsbG8=").expect("valid base64");
        assert_eq!(bytes, b"hello");
    }

    #[test]
    fn rejects_invalid_base64_payload() {
        assert!(decode_base64_payload("not base64 !!").is_err());
        assert!(decode_base64_payload("").is_err());
    }

    #[test]
    fn writes_bytes_to_disk() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("export.bin");
        write_bytes(&path.display().to_string(), b"payload").expect("write file");
        assert_eq!(std::fs::read(&path).expect("read file"), b"payload");
    }

    #[test]
    fn rejects_empty_path() {
        assert!(write_bytes("   ", b"payload").is_err());
    }

    #[test]
    fn read_text_file_round_trips_base64() {
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("payloads.txt");
        std::fs::write(&path, "line1\nline2\n").expect("write file");
        let encoded = read_text_file(path.display().to_string()).expect("read file");
        assert_eq!(STANDARD.decode(encoded).expect("decode"), b"line1\nline2\n");
    }

    #[test]
    fn read_text_file_rejects_empty_path() {
        assert!(read_text_file("  ".to_string()).is_err());
    }
}
