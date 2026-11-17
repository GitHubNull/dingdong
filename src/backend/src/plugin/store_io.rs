use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{SecondsFormat, Utc};
use sha2::{Digest, Sha256};

use super::manifest::PluginManifest;
use super::store::{StoreFile, StoredPlugin, MAX_PLUGINS};
use super::store_ui::UiFiles;
use crate::utils::config_io::load_yaml_or_legacy;

const MAX_STORE_BYTES: u64 = 1024 * 1024;
const MAX_SOURCE_BYTES: u64 = 128 * 1024;
const MAX_COMPANION_BYTES: u64 = 256 * 1024;
const MAX_TOTAL_COMPANION_BYTES: u64 = 1024 * 1024;
const MANIFEST_FILE_NAME: &str = "plugin.yaml";
static ID_SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone)]
pub struct PluginSources {
    pub entry: String,
    pub companions: Vec<(String, String)>,
}

impl PluginSources {
    pub fn combined(&self) -> String {
        let capacity = self.entry.len()
            + self
                .companions
                .iter()
                .map(|(_, source)| source.len() + 1)
                .sum::<usize>();
        let mut text = String::with_capacity(capacity);
        text.push_str(&self.entry);
        for (_, source) in &self.companions {
            text.push('\n');
            text.push_str(source);
        }
        text
    }
}

pub(super) fn materialize_plugin(
    target_dir: &Path,
    manifest: &PluginManifest,
    sources: &PluginSources,
    ui: Option<&UiFiles>,
) -> Result<(), String> {
    fs::create_dir_all(target_dir)
        .map_err(|error| format!("failed to create plugin directory: {error}"))?;
    let manifest_bytes = serde_yaml::to_string(manifest)
        .map_err(|error| format!("failed to encode plugin manifest: {error}"))?;
    fs::write(target_dir.join(MANIFEST_FILE_NAME), manifest_bytes)
        .map_err(|error| format!("failed to write plugin manifest: {error}"))?;
    fs::write(target_dir.join(&manifest.entry), &sources.entry)
        .map_err(|error| format!("failed to write plugin source: {error}"))?;
    for (name, source) in &sources.companions {
        fs::write(target_dir.join(name), source)
            .map_err(|error| format!("failed to write plugin companion {name}: {error}"))?;
    }
    if let Some(ui) = ui {
        super::store_ui::write_ui_files(target_dir, ui)?;
    }
    Ok(())
}

pub(super) fn read_source_limited(path: &Path) -> Result<String, String> {
    read_text_limited(path, MAX_SOURCE_BYTES)
}

pub(super) fn read_companion_limited(path: &Path) -> Result<String, String> {
    read_text_limited(path, MAX_COMPANION_BYTES)
}

fn read_text_limited(path: &Path, limit: u64) -> Result<String, String> {
    let bytes = fs::read(path)
        .map_err(|error| format!("failed to read plugin file {}: {error}", path.display()))?;
    if bytes.len() as u64 > limit {
        return Err(format!(
            "plugin source {} exceeds the {limit} byte limit",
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

pub(super) fn source_hash(manifest: &PluginManifest, sources: &PluginSources) -> String {
    let mut hasher = Sha256::new();
    hasher.update((sources.entry.len() as u64).to_be_bytes());
    hasher.update(sources.entry.as_bytes());
    let mut companions: Vec<&(String, String)> = sources.companions.iter().collect();
    companions.sort_by(|left, right| left.0.cmp(&right.0));
    for (name, source) in companions {
        hasher.update((name.len() as u64).to_be_bytes());
        hasher.update(name.as_bytes());
        hasher.update((source.len() as u64).to_be_bytes());
        hasher.update(source.as_bytes());
    }
    let manifest_bytes = serde_json::to_vec(manifest).unwrap_or_default();
    hasher.update((manifest_bytes.len() as u64).to_be_bytes());
    hasher.update(&manifest_bytes);
    format!("{:x}", hasher.finalize())
}

pub(super) fn read_plugin_sources(
    source_dir: &Path,
    manifest: &PluginManifest,
) -> Result<PluginSources, String> {
    let entry = read_source_limited(&source_dir.join(&manifest.entry))?;
    let mut companions = Vec::with_capacity(manifest.files.len());
    let mut total = 0u64;
    for name in &manifest.files {
        let path = source_dir.join(name);
        let bytes = fs::read(&path).map_err(|error| {
            format!(
                "failed to read plugin companion {}: {error}",
                path.display()
            )
        })?;
        if bytes.len() as u64 > MAX_COMPANION_BYTES {
            return Err(format!(
                "plugin companion {} exceeds the {MAX_COMPANION_BYTES} byte limit",
                path.display()
            ));
        }
        total += bytes.len() as u64;
        if total > MAX_TOTAL_COMPANION_BYTES {
            return Err(format!(
                "plugin companion sources exceed the {MAX_TOTAL_COMPANION_BYTES} byte limit"
            ));
        }
        let source = String::from_utf8(bytes)
            .map_err(|_| format!("plugin companion {} is not valid UTF-8", path.display()))?;
        validate_companion_source(name, &source)?;
        companions.push((name.clone(), source));
    }
    Ok(PluginSources { entry, companions })
}

pub(super) fn validate_companion_source(name: &str, source: &str) -> Result<(), String> {
    if !source.lines().any(|line| line.trim() == "package main") {
        return Err(format!(
            "plugin companion file {name} must declare `package main`"
        ));
    }
    if source.contains("func main(") {
        return Err(format!(
            "plugin companion file {name} must not define `func main`"
        ));
    }
    if source.lines().any(|line| {
        let trimmed = line.trim_start();
        trimmed.starts_with("//go:build") || trimmed.starts_with("// +build")
    }) {
        return Err(format!(
            "plugin companion file {name} must not use build constraints"
        ));
    }
    Ok(())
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
    let loaded =
        load_yaml_or_legacy::<StoreFile>(path, &path.with_extension("json"), MAX_STORE_BYTES);
    let Some(store) = loaded.value else {
        if let Some(warning) = loaded.warning {
            return Err(warning);
        }
        return Ok(Vec::new());
    };
    if let Some(warning) = loaded.warning {
        tracing::warn!(path = %path.display(), %warning, "plugin store migrated with warning");
    }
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
    let bytes = serde_yaml::to_string(&store)
        .map_err(|error| format!("failed to serialize plugin store: {error}"))?;
    atomic_write(path, bytes.as_bytes())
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
