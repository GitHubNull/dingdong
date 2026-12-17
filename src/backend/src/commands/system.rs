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

const MAX_STITCH_CHUNKS: usize = 64;
/// 与前端 FULL_SHOT_MAX_PIXELS 对齐的拼接输出像素上限
const MAX_STITCH_PIXELS: u64 = 120_000_000;

/// 长报文截图分段栅格化后的后端纵向拼接：等宽校验后逐张叠加输出 PNG
#[tauri::command]
pub fn stitch_png_chunks(chunks: Vec<String>) -> AppResult<String> {
    let bytes = stitch_png_base64(&chunks)?;
    Ok(STANDARD.encode(bytes))
}

fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 24 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return None;
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    Some((width, height))
}

fn stitch_png_base64(chunks: &[String]) -> AppResult<Vec<u8>> {
    if chunks.is_empty() {
        return Err("没有可拼接的截图分片".to_string());
    }
    if chunks.len() > MAX_STITCH_CHUNKS {
        return Err("截图分片数量超过上限".to_string());
    }
    let mut raw_chunks = Vec::with_capacity(chunks.len());
    for chunk in chunks {
        raw_chunks.push(decode_base64_payload(chunk)?);
    }
    // 仅从 IHDR 读尺寸，避免整批分片解码后同时驻留内存
    let mut width = 0u32;
    let mut total_height: u64 = 0;
    for raw in &raw_chunks {
        let (chunk_width, chunk_height) =
            png_dimensions(raw).ok_or_else(|| "截图分片不是有效的 PNG".to_string())?;
        if chunk_width == 0 || chunk_height == 0 {
            return Err("截图分片尺寸无效".to_string());
        }
        if width == 0 {
            width = chunk_width;
        }
        if chunk_width != width {
            return Err("截图分片宽度不一致".to_string());
        }
        total_height += u64::from(chunk_height);
    }
    if u64::from(width) * total_height > MAX_STITCH_PIXELS {
        return Err("拼接结果超过像素上限".to_string());
    }
    let total_height = u32::try_from(total_height).map_err(|_| "拼接结果高度溢出".to_string())?;
    let mut canvas = image::RgbaImage::new(width, total_height);
    let mut offset = 0i64;
    for raw in raw_chunks {
        let image = image::load_from_memory_with_format(&raw, image::ImageFormat::Png)
            .map_err(|error| format!("截图分片解码失败: {error}"))?
            .to_rgba8();
        if image.width() != width {
            return Err("截图分片宽度不一致".to_string());
        }
        image::imageops::overlay(&mut canvas, &image, 0, offset);
        offset += i64::from(image.height());
    }
    let mut output = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut output);
    image::DynamicImage::ImageRgba8(canvas)
        .write_to(&mut cursor, image::ImageFormat::Png)
        .map_err(|error| format!("拼接截图编码失败: {error}"))?;
    Ok(output)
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

    fn solid_png(width: u32, height: u32, rgba: [u8; 4]) -> String {
        let mut image = image::RgbaImage::new(width, height);
        for pixel in image.pixels_mut() {
            *pixel = image::Rgba(rgba);
        }
        let mut out = Vec::new();
        let mut cursor = std::io::Cursor::new(&mut out);
        image::DynamicImage::ImageRgba8(image)
            .write_to(&mut cursor, image::ImageFormat::Png)
            .expect("encode png");
        STANDARD.encode(out)
    }

    #[test]
    fn stitches_png_chunks_vertically() {
        let red = solid_png(2, 2, [255, 0, 0, 255]);
        let blue = solid_png(2, 3, [0, 0, 255, 255]);
        let stitched = stitch_png_base64(&[red, blue]).expect("stitch ok");
        let decoded = image::load_from_memory(&stitched)
            .expect("decode stitched png")
            .to_rgba8();
        assert_eq!(decoded.dimensions(), (2, 5));
        assert_eq!(decoded.get_pixel(0, 0).0, [255, 0, 0, 255]);
        assert_eq!(decoded.get_pixel(1, 1).0, [255, 0, 0, 255]);
        assert_eq!(decoded.get_pixel(0, 2).0, [0, 0, 255, 255]);
        assert_eq!(decoded.get_pixel(1, 4).0, [0, 0, 255, 255]);
    }

    #[test]
    fn rejects_mismatched_chunk_widths() {
        let first = solid_png(2, 2, [255, 0, 0, 255]);
        let second = solid_png(3, 2, [0, 0, 255, 255]);
        assert!(stitch_png_base64(&[first, second]).is_err());
    }

    #[test]
    fn rejects_invalid_chunk_payloads() {
        assert!(stitch_png_base64(&[]).is_err());
        assert!(stitch_png_base64(&["not base64 !!".to_string()]).is_err());
        assert!(stitch_png_base64(&[STANDARD.encode(b"not png")]).is_err());
    }
}
