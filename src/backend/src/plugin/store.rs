use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};
use tracing::warn;

use crate::utils::config_io::write_yaml_atomic;

use super::manifest::{extract_inline_manifest, PluginManifest};
use super::model::MAX_PRIORITY;
use super::store_io::{
    atomic_write, candidate_dir, generate_id, load_store, materialize_plugin, now, persist,
    read_limited, read_optional, read_source_limited, read_ui_files, sanitize_dir_name,
    sort_plugins, source_hash, UiFiles, MAX_UI_FILE_BYTES,
};

const STORE_FILE_NAME: &str = "plugins.yaml";
const PLUGINS_DIR_NAME: &str = "plugins";
const CONFIG_FILE_NAME: &str = "config.yaml";
const LEGACY_CONFIG_FILE_NAME: &str = "config.json";
const MANIFEST_FILE_NAME: &str = "plugin.yaml";
const LEGACY_MANIFEST_FILE_NAME: &str = "plugin.json";
const MAX_CONFIG_BYTES: u64 = 64 * 1024;
pub const MAX_PLUGINS: usize = 64;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredPlugin {
    pub id: String,
    pub dir: String,
    pub manifest: PluginManifest,
    #[serde(default)]
    pub enabled: bool,
    pub sha256: String,
    pub added_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoreFile {
    pub version: u32,
    #[serde(default)]
    pub plugins: Vec<StoredPlugin>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UiBundle {
    pub html: String,
    pub css: Option<String>,
    pub js: Option<String>,
}

pub struct PluginStore {
    path: PathBuf,
    plugins_dir: PathBuf,
    plugins: Mutex<Vec<StoredPlugin>>,
}

impl PluginStore {
    pub fn new(config_dir: &Path) -> Result<Self, String> {
        let path = config_dir.join(STORE_FILE_NAME);
        let plugins_dir = config_dir.join(PLUGINS_DIR_NAME);
        let plugins = load_store(&path)?;
        let store = Self {
            path,
            plugins_dir,
            plugins: Mutex::new(plugins),
        };
        store.migrate_manifests();
        Ok(store)
    }

    fn migrate_manifests(&self) {
        for plugin in self.list() {
            let dir = self.plugin_dir(&plugin);
            let manifest_path = dir.join(MANIFEST_FILE_NAME);
            if manifest_path.exists() {
                continue;
            }
            let Ok(serialized) = serde_yaml::to_string(&plugin.manifest) else {
                continue;
            };
            if let Err(error) = atomic_write(&manifest_path, serialized.as_bytes()) {
                warn!(path = %manifest_path.display(), %error, "failed to migrate plugin manifest to YAML");
            }
        }
    }

    pub fn list(&self) -> Vec<StoredPlugin> {
        let mut plugins = self.lock().clone();
        sort_plugins(&mut plugins);
        plugins
    }

    pub fn get(&self, id: &str) -> Option<StoredPlugin> {
        self.lock().iter().find(|plugin| plugin.id == id).cloned()
    }

    pub fn add_from_path(&self, source_path: &Path) -> Result<StoredPlugin, String> {
        let (manifest, source, ui) = read_plugin_source(source_path)?;
        let mut plugins = self.lock();
        if plugins.len() >= MAX_PLUGINS {
            return Err(format!("plugin store is limited to {MAX_PLUGINS} plugins"));
        }
        if plugins
            .iter()
            .any(|plugin| plugin.manifest.name == manifest.name)
        {
            return Err(format!("plugin name {} is already used", manifest.name));
        }
        let id = generate_id();
        let dir = format!(
            "{}-{}",
            sanitize_dir_name(&manifest.name),
            &id[id.len() - 8..]
        );
        let target_dir = self.plugins_dir.join(&dir);
        let sha256 = source_hash(&manifest, &source);
        let record = StoredPlugin {
            id,
            dir,
            manifest,
            enabled: false,
            sha256,
            added_at: now(),
        };
        let mut candidate = plugins.clone();
        candidate.push(record.clone());
        persist(&self.path, &candidate)?;
        if let Err(error) = materialize_plugin(&target_dir, &record.manifest, &source, ui.as_ref())
        {
            let _ = fs::remove_dir_all(&target_dir);
            return Err(error);
        }
        *plugins = candidate;
        Ok(record)
    }

    pub fn remove(&self, id: &str) -> Result<Option<PathBuf>, String> {
        let mut plugins = self.lock();
        let mut candidate = plugins.clone();
        let before = candidate.len();
        candidate.retain(|plugin| plugin.id != id);
        if candidate.len() == before {
            return Ok(None);
        }
        persist(&self.path, &candidate)?;
        let dir = candidate_dir(&self.plugins_dir, &plugins, id);
        *plugins = candidate;
        Ok(dir)
    }

    pub fn set_enabled(&self, id: &str, enabled: bool) -> Result<Vec<StoredPlugin>, String> {
        self.mutate(id, |plugin| plugin.enabled = enabled)
    }

    pub fn set_priority(&self, id: &str, priority: u32) -> Result<Vec<StoredPlugin>, String> {
        if priority == 0 {
            return Err("plugin priority 0 is reserved for built-in plugins".to_string());
        }
        if priority > MAX_PRIORITY {
            return Err(format!("plugin priority must be at most {MAX_PRIORITY}"));
        }
        self.mutate(id, |plugin| plugin.manifest.priority = priority)
    }

    pub fn plugin_dir(&self, plugin: &StoredPlugin) -> PathBuf {
        self.plugins_dir.join(&plugin.dir)
    }

    pub fn read_source(&self, plugin: &StoredPlugin) -> Result<String, String> {
        let path = self.plugin_dir(plugin).join(&plugin.manifest.entry);
        fs::read_to_string(&path)
            .map_err(|error| format!("failed to read plugin source {}: {error}", path.display()))
    }

    pub fn read_config(&self, plugin: &StoredPlugin) -> Result<serde_json::Value, String> {
        let dir = self.plugin_dir(plugin);
        let path = dir.join(CONFIG_FILE_NAME);
        match fs::read(&path) {
            Ok(bytes) => {
                if bytes.len() as u64 > MAX_CONFIG_BYTES {
                    return Err(format!("plugin config {} is too large", path.display()));
                }
                serde_yaml::from_slice(&bytes)
                    .map_err(|error| format!("failed to parse plugin config: {error}"))
            }
            Err(error) if error.kind() == ErrorKind::NotFound => {
                self.read_legacy_config(&dir.join(LEGACY_CONFIG_FILE_NAME), &path)
            }
            Err(error) => Err(format!("failed to read plugin config: {error}")),
        }
    }

    fn read_legacy_config(
        &self,
        legacy_path: &Path,
        target_path: &Path,
    ) -> Result<serde_json::Value, String> {
        let bytes = match fs::read(legacy_path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(serde_json::json!({})),
            Err(error) => return Err(format!("failed to read plugin config: {error}")),
        };
        if bytes.len() as u64 > MAX_CONFIG_BYTES {
            return Err(format!(
                "plugin config {} is too large",
                legacy_path.display()
            ));
        }
        let config: serde_json::Value = serde_json::from_slice(&bytes)
            .map_err(|error| format!("failed to parse plugin config: {error}"))?;
        if let Err(error) = write_yaml_atomic(target_path, &config) {
            warn!(path = %target_path.display(), %error, "failed to migrate plugin config to YAML");
        }
        Ok(config)
    }

    pub fn write_config(
        &self,
        plugin: &StoredPlugin,
        config: &serde_json::Value,
    ) -> Result<(), String> {
        let bytes = serde_yaml::to_string(config)
            .map_err(|error| format!("failed to encode plugin config: {error}"))?
            .into_bytes();
        if bytes.len() as u64 > MAX_CONFIG_BYTES {
            return Err(format!("plugin config exceeds {MAX_CONFIG_BYTES} bytes"));
        }
        atomic_write(&self.plugin_dir(plugin).join(CONFIG_FILE_NAME), &bytes)
    }

    pub fn read_ui(&self, plugin: &StoredPlugin) -> Result<UiBundle, String> {
        let Some(ui) = &plugin.manifest.ui else {
            return Err(format!("plugin {} has no ui section", plugin.manifest.name));
        };
        let dir = self.plugin_dir(plugin);
        let html = read_limited(&dir.join(&ui.entry), MAX_UI_FILE_BYTES)?;
        let css = read_optional(&dir.join("ui/style.css"), MAX_UI_FILE_BYTES)?;
        let js = read_optional(&dir.join("ui/script.js"), MAX_UI_FILE_BYTES)?;
        Ok(UiBundle { html, css, js })
    }

    fn mutate(
        &self,
        id: &str,
        change: impl Fn(&mut StoredPlugin),
    ) -> Result<Vec<StoredPlugin>, String> {
        let mut plugins = self.lock();
        if !plugins.iter().any(|plugin| plugin.id == id) {
            return Err(format!("plugin {id} does not exist"));
        }
        let mut candidate = plugins.clone();
        for plugin in &mut candidate {
            if plugin.id == id {
                change(plugin);
            }
        }
        persist(&self.path, &candidate)?;
        *plugins = candidate.clone();
        sort_plugins(&mut candidate);
        Ok(candidate)
    }

    fn lock(&self) -> MutexGuard<'_, Vec<StoredPlugin>> {
        self.plugins
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn read_plugin_source(
    source_path: &Path,
) -> Result<(PluginManifest, String, Option<UiFiles>), String> {
    // 选中目录内的 plugin.yaml / plugin.json 时按整个插件目录导入
    let is_manifest = source_path.is_file()
        && source_path
            .file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| name == MANIFEST_FILE_NAME || name == LEGACY_MANIFEST_FILE_NAME);
    let source_path = if is_manifest {
        source_path
            .parent()
            .ok_or_else(|| format!("plugin manifest {} has no parent", source_path.display()))?
    } else {
        source_path
    };
    if source_path.is_dir() {
        let manifest_path = [MANIFEST_FILE_NAME, LEGACY_MANIFEST_FILE_NAME]
            .into_iter()
            .map(|name| source_path.join(name))
            .find(|path| path.is_file())
            .ok_or_else(|| {
                format!(
                    "failed to read plugin manifest in {}: expected plugin.yaml",
                    source_path.display()
                )
            })?;
        let manifest_bytes = fs::read(&manifest_path).map_err(|error| {
            format!(
                "failed to read plugin manifest {}: {error}",
                manifest_path.display()
            )
        })?;
        let manifest = PluginManifest::parse(&manifest_bytes)?;
        let source = read_source_limited(&source_path.join(&manifest.entry))?;
        let ui = match &manifest.ui {
            Some(ui) => Some(read_ui_files(source_path, ui)?),
            None => None,
        };
        Ok((manifest, source, ui))
    } else {
        let source = read_source_limited(source_path)?;
        let Some(inline) = extract_inline_manifest(&source) else {
            return Err(format!(
                "single-file plugin {} needs a first-line {} manifest comment",
                source_path.display(),
                super::manifest::INLINE_MANIFEST_PREFIX
            ));
        };
        let manifest = PluginManifest::parse(inline.as_bytes())?;
        if manifest.ui.is_some() {
            return Err(
                "single-file plugins cannot declare a ui section; use a plugin directory"
                    .to_string(),
            );
        }
        Ok((manifest, source, None))
    }
}
