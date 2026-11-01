use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{SecondsFormat, Utc};
use sha2::{Digest, Sha256};

use super::manifest::PluginManifest;
use super::store::{StoreFile, StoredPlugin, MAX_PLUGINS};

const MAX_STORE_BYTES: u64 = 1024 * 1024;
const MAX_SOURCE_BYTES: u64 = 128 * 1024;
pub(super) const MAX_UI_FILE_BYTES: u64 = 256 * 1024;
static ID_SEQUENCE: AtomicU64 = AtomicU64::new(0);

pub(super) struct UiFiles {
    entry_name: String,
    html: String,
    css: Option<String>,
    js: Option<String>,
}

pub(super) fn read_ui_files(
    source_dir: &Path,
    ui: &super::manifest::UiSection,
) -> Result<UiFiles, String> {
    let html = read_limited(&source_dir.join(&ui.entry), MAX_UI_FILE_BYTES)?;
    let css = read_optional(&source_dir.join("ui/style.css"), MAX_UI_FILE_BYTES)?;
    let js = read_optional(&source_dir.join("ui/script.js"), MAX_UI_FILE_BYTES)?;
    let total = html.len() + css.as_deref().map_or(0, str::len) + js.as_deref().map_or(0, str::len);
    if total as u64 > MAX_UI_FILE_BYTES * 4 {
        return Err("plugin ui files exceed the 1 MiB total limit".to_string());
    }
    let entry_name = Path::new(&ui.entry)
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("plugin ui entry {} is not a valid file name", ui.entry))?
        .to_string();
    Ok(UiFiles {
        entry_name,
        html,
        css,
        js,
    })
}

pub(super) fn materialize_plugin(
    target_dir: &Path,
    manifest: &PluginManifest,
    source: &str,
    ui: Option<&UiFiles>,
) -> Result<(), String> {
    fs::create_dir_all(target_dir)
        .map_err(|error| format!("failed to create plugin directory: {error}"))?;
    let manifest_bytes = serde_json::to_vec_pretty(manifest)
        .map_err(|error| format!("failed to encode plugin manifest: {error}"))?;
    fs::write(target_dir.join("plugin.json"), manifest_bytes)
        .map_err(|error| format!("failed to write plugin manifest: {error}"))?;
    fs::write(target_dir.join(&manifest.entry), source)
        .map_err(|error| format!("failed to write plugin source: {error}"))?;
    if let Some(ui) = ui {
        let ui_dir = target_dir.join("ui");
        fs::create_dir_all(&ui_dir)
            .map_err(|error| format!("failed to create plugin ui directory: {error}"))?;
        fs::write(ui_dir.join(&ui.entry_name), &ui.html)
            .map_err(|error| format!("failed to write plugin ui entry: {error}"))?;
        if let Some(css) = &ui.css {
            fs::write(ui_dir.join("style.css"), css)
                .map_err(|error| format!("failed to write plugin ui css: {error}"))?;
        }
        if let Some(js) = &ui.js {
            fs::write(ui_dir.join("script.js"), js)
                .map_err(|error| format!("failed to write plugin ui script: {error}"))?;
        }
    }
    Ok(())
}

pub(super) fn read_source_limited(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path)
        .map_err(|error| format!("failed to read plugin file {}: {error}", path.display()))?;
    if bytes.len() as u64 > MAX_SOURCE_BYTES {
        return Err(format!(
            "plugin source {} exceeds the {MAX_SOURCE_BYTES} byte limit",
            path.display()
        ));
    }
    String::from_utf8(bytes)
        .map_err(|_| format!("plugin source {} is not valid UTF-8", path.display()))
}

pub(super) fn read_limited(path: &Path, limit: u64) -> Result<String, String> {
    let bytes = fs::read(path)
        .map_err(|error| format!("failed to read plugin file {}: {error}", path.display()))?;
    if bytes.len() as u64 > limit {
        return Err(format!(
            "plugin file {} exceeds the {limit} byte limit",
            path.display()
        ));
    }
    String::from_utf8(bytes)
        .map_err(|_| format!("plugin file {} is not valid UTF-8", path.display()))
}

pub(super) fn read_optional(path: &Path, limit: u64) -> Result<Option<String>, String> {
    match fs::read(path) {
        Ok(bytes) => {
            if bytes.len() as u64 > limit {
                return Err(format!(
                    "plugin file {} exceeds the {limit} byte limit",
                    path.display()
                ));
            }
            String::from_utf8(bytes)
                .map(Some)
                .map_err(|_| format!("plugin file {} is not valid UTF-8", path.display()))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!(
            "failed to read plugin file {}: {error}",
            path.display()
        )),
    }
}

pub(super) fn candidate_dir(
    plugins_dir: &Path,
    plugins: &[StoredPlugin],
    id: &str,
) -> Option<PathBuf> {
    plugins
        .iter()
        .find(|plugin| plugin.id == id)
        .map(|plugin| plugins_dir.join(&plugin.dir))
}

pub(super) fn source_hash(manifest: &PluginManifest, source: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update((source.len() as u64).to_be_bytes());
    hasher.update(source.as_bytes());
    let manifest_bytes = serde_json::to_vec(manifest).unwrap_or_default();
    hasher.update((manifest_bytes.len() as u64).to_be_bytes());
    hasher.update(&manifest_bytes);
    format!("{:x}", hasher.finalize())
}

pub(super) fn sort_plugins(plugins: &mut [StoredPlugin]) {
    plugins.sort_by(|a, b| {
        a.manifest
            .priority
            .cmp(&b.manifest.priority)
            .then_with(|| a.manifest.name.cmp(&b.manifest.name))
    });
}

pub(super) fn load_store(path: &Path) -> Result<Vec<StoredPlugin>, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => {
            return Err(format!(
                "failed to read plugin store {}: {error}",
                path.display()
            ))
        }
    };
    if bytes.len() as u64 > MAX_STORE_BYTES {
        return Err(format!("plugin store {} is too large", path.display()));
    }
    let store: StoreFile = serde_json::from_slice(&bytes)
        .map_err(|error| format!("failed to parse plugin store {}: {error}", path.display()))?;
    if store.version != 1 {
        return Err(format!(
            "unsupported plugin store version {}",
            store.version
        ));
    }
    validate_store(&store.plugins)?;
    Ok(store.plugins)
}

pub(super) fn validate_store(plugins: &[StoredPlugin]) -> Result<(), String> {
    if plugins.len() > MAX_PLUGINS {
        return Err(format!("plugin store exceeds {MAX_PLUGINS} entries"));
    }
    let mut ids = std::collections::HashSet::with_capacity(plugins.len());
    let mut names = std::collections::HashSet::with_capacity(plugins.len());
    for plugin in plugins {
        plugin.manifest.validate()?;
        if plugin.id.trim().is_empty() || plugin.id.len() > 128 {
            return Err("persisted plugin id is invalid".to_string());
        }
        if !ids.insert(&plugin.id) {
            return Err(format!("duplicate plugin id {}", plugin.id));
        }
        if !names.insert(&plugin.manifest.name) {
            return Err(format!("duplicate plugin name {}", plugin.manifest.name));
        }
    }
    Ok(())
}

pub(super) fn persist(path: &Path, plugins: &[StoredPlugin]) -> Result<(), String> {
    let store = StoreFile {
        version: 1,
        plugins: plugins.to_vec(),
    };
    let bytes = serde_json::to_vec_pretty(&store)
        .map_err(|error| format!("failed to serialize plugin store: {error}"))?;
    atomic_write(path, &bytes)
}

pub(super) fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("path {} has no parent", path.display()))?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("failed to create directory {}: {error}", parent.display()))?;
    let sequence = ID_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    let temporary = parent.join(format!(
        ".{}.{}.{}.tmp",
        "dingdong",
        std::process::id(),
        sequence
    ));
    let result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|error| format!("failed to create temporary file: {error}"))?;
        file.write_all(bytes)
            .map_err(|error| format!("failed to write temporary file: {error}"))?;
        file.sync_all()
            .map_err(|error| format!("failed to sync temporary file: {error}"))?;
        fs::rename(&temporary, path)
            .map_err(|error| format!("failed to replace {}: {error}", path.display()))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

pub(super) fn sanitize_dir_name(name: &str) -> String {
    let sanitized: String = name
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' || ch == '.' {
                ch
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = sanitized.trim_matches(['-', '.']);
    if trimmed.is_empty() {
        "plugin".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

pub(super) fn generate_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let sequence = ID_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    format!("plugin-{nanos:x}-{}-{sequence:x}", std::process::id())
}

pub(super) fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
