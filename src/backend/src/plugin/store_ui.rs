use std::fs;
use std::path::Path;

use super::manifest::{UiMode, UiSection};
use super::store_io::{read_limited, read_optional};

pub(super) const MAX_UI_FILE_BYTES: u64 = 256 * 1024;
const MAX_STATIC_UI_FILE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_STATIC_UI_TOTAL_BYTES: u64 = 16 * 1024 * 1024;
const MAX_STATIC_UI_FILES: usize = 512;

pub(super) enum UiFiles {
    Inline {
        entry_name: String,
        html: String,
        css: Option<String>,
        js: Option<String>,
    },
    Static {
        assets: Vec<UiAsset>,
    },
}

pub(super) struct UiAsset {
    pub path: String,
    pub bytes: Vec<u8>,
}

pub(super) fn read_ui_files(source_dir: &Path, ui: &UiSection) -> Result<UiFiles, String> {
    match ui.mode {
        UiMode::Inline => {
            let html = read_limited(&source_dir.join(&ui.entry), MAX_UI_FILE_BYTES)?;
            let css = read_optional(&source_dir.join("ui/style.css"), MAX_UI_FILE_BYTES)?;
            let js = read_optional(&source_dir.join("ui/script.js"), MAX_UI_FILE_BYTES)?;
            let total =
                html.len() + css.as_deref().map_or(0, str::len) + js.as_deref().map_or(0, str::len);
            if total as u64 > MAX_UI_FILE_BYTES * 4 {
                return Err("plugin ui files exceed the 1 MiB total limit".to_string());
            }
            let entry_name = Path::new(&ui.entry)
                .file_name()
                .and_then(|name| name.to_str())
                .ok_or_else(|| format!("plugin ui entry {} is not a valid file name", ui.entry))?
                .to_string();
            Ok(UiFiles::Inline {
                entry_name,
                html,
                css,
                js,
            })
        }
        UiMode::Static => read_static_ui(source_dir, ui),
    }
}

fn read_static_ui(source_dir: &Path, ui: &UiSection) -> Result<UiFiles, String> {
    let entry_path = source_dir.join(&ui.entry);
    if !entry_path.is_file() {
        return Err(format!(
            "plugin ui entry {} does not exist",
            entry_path.display()
        ));
    }
    let root = source_dir.join("ui");
    let mut assets = Vec::new();
    let mut total = 0u64;
    let mut stack = vec![root];
    while let Some(dir) = stack.pop() {
        let entries = fs::read_dir(&dir).map_err(|error| {
            format!(
                "failed to read plugin ui directory {}: {error}",
                dir.display()
            )
        })?;
        for entry in entries {
            let entry = entry.map_err(|error| {
                format!(
                    "failed to read plugin ui entry in {}: {error}",
                    dir.display()
                )
            })?;
            let path = entry.path();
            let metadata = fs::symlink_metadata(&path).map_err(|error| {
                format!("failed to stat plugin ui file {}: {error}", path.display())
            })?;
            if metadata.file_type().is_symlink() {
                return Err(format!(
                    "plugin ui file {} must not be a symlink",
                    path.display()
                ));
            }
            if metadata.is_dir() {
                stack.push(path);
                continue;
            }
            if !metadata.is_file() {
                continue;
            }
            if metadata.len() > MAX_STATIC_UI_FILE_BYTES {
                return Err(format!(
                    "plugin ui file {} exceeds the {} byte limit",
                    path.display(),
                    MAX_STATIC_UI_FILE_BYTES
                ));
            }
            total += metadata.len();
            if total > MAX_STATIC_UI_TOTAL_BYTES {
                return Err(format!(
                    "plugin ui files exceed the {MAX_STATIC_UI_TOTAL_BYTES} byte total limit"
                ));
            }
            if assets.len() >= MAX_STATIC_UI_FILES {
                return Err(format!(
                    "plugin ui files exceed the {MAX_STATIC_UI_FILES} file limit"
                ));
            }
            let relative = path
                .strip_prefix(source_dir)
                .map_err(|error| format!("failed to resolve plugin ui path: {error}"))?;
            let relative = relative.to_string_lossy().replace('\\', "/");
            if !relative.starts_with("ui/") {
                continue;
            }
            let bytes = fs::read(&path).map_err(|error| {
                format!("failed to read plugin ui file {}: {error}", path.display())
            })?;
            assets.push(UiAsset {
                path: relative,
                bytes,
            });
        }
    }
    if !assets.iter().any(|asset| asset.path == ui.entry) {
        return Err(format!("plugin ui entry {} was not imported", ui.entry));
    }
    Ok(UiFiles::Static { assets })
}

pub(super) fn write_ui_files(target_dir: &Path, ui: &UiFiles) -> Result<(), String> {
    match ui {
        UiFiles::Inline {
            entry_name,
            html,
            css,
            js,
        } => {
            let ui_dir = target_dir.join("ui");
            fs::create_dir_all(&ui_dir)
                .map_err(|error| format!("failed to create plugin ui directory: {error}"))?;
            fs::write(ui_dir.join(entry_name), html)
                .map_err(|error| format!("failed to write plugin ui entry: {error}"))?;
            if let Some(css) = css {
                fs::write(ui_dir.join("style.css"), css)
                    .map_err(|error| format!("failed to write plugin ui css: {error}"))?;
            }
            if let Some(js) = js {
                fs::write(ui_dir.join("script.js"), js)
                    .map_err(|error| format!("failed to write plugin ui script: {error}"))?;
            }
        }
        UiFiles::Static { assets } => {
            for asset in assets {
                let path = target_dir.join(&asset.path);
                if let Some(parent) = path.parent() {
                    fs::create_dir_all(parent).map_err(|error| {
                        format!("failed to create plugin ui directory: {error}")
                    })?;
                }
                fs::write(&path, &asset.bytes).map_err(|error| {
                    format!("failed to write plugin ui file {}: {error}", path.display())
                })?;
            }
        }
    }
    Ok(())
}
