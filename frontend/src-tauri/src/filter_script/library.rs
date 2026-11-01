use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{SecondsFormat, Utc};
use serde::{Deserialize, Serialize};

use super::runner::MAX_SOURCE_BYTES;

const LIBRARY_FILE_NAME: &str = "request-filter-scripts.json";
const MAX_NAME_BYTES: usize = 128;
const MAX_ID_BYTES: usize = 128;
const MAX_SCRIPTS: usize = 256;
const MAX_LIBRARY_BYTES: u64 = 32 * 1024 * 1024;
static ID_SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterScript {
    pub id: String,
    pub name: String,
    pub source: String,
    pub updated_at: String,
    #[serde(default)]
    pub enabled: bool,
}

pub struct ScriptLibraryStore {
    path: PathBuf,
    scripts: Mutex<Vec<FilterScript>>,
}

impl ScriptLibraryStore {
    pub fn new(config_dir: impl Into<PathBuf>) -> Result<Self, String> {
        let path = config_dir.into().join(LIBRARY_FILE_NAME);
        let scripts = load_library(&path)?;
        Ok(Self {
            path,
            scripts: Mutex::new(scripts),
        })
    }

    pub fn list(&self) -> Vec<FilterScript> {
        self.lock().clone()
    }

    #[cfg(test)]
    pub fn snapshot(&self) -> Vec<FilterScript> {
        self.list()
    }

    pub fn upsert(&self, mut script: FilterScript) -> Result<FilterScript, String> {
        script.id = script.id.trim().to_string();
        script.name = script.name.trim().to_string();
        if script.id.is_empty() {
            script.id = generate_id();
        }
        script.updated_at = now();
        validate_script(&script)?;

        let mut scripts = self.lock();
        let mut candidate = scripts.clone();
        if let Some(existing) = candidate.iter_mut().find(|item| item.id == script.id) {
            script.enabled = existing.enabled;
            *existing = script.clone();
        } else {
            script.enabled = false;
            candidate.push(script.clone());
        }
        validate_library(&candidate)?;
        persist(&self.path, &candidate)?;
        *scripts = candidate;
        Ok(script)
    }

    pub fn set_enabled(&self, id: &str, enabled: bool) -> Result<Vec<FilterScript>, String> {
        let id = id.trim();
        if id.is_empty() {
            return Err("script id is empty".to_string());
        }
        let mut scripts = self.lock();
        if !scripts.iter().any(|script| script.id == id) {
            return Err(format!("script {id} does not exist"));
        }
        let mut candidate = scripts.clone();
        for script in &mut candidate {
            script.enabled = enabled && script.id == id;
        }
        persist(&self.path, &candidate)?;
        *scripts = candidate.clone();
        Ok(candidate)
    }

    pub fn delete(&self, id: &str) -> Result<bool, String> {
        let id = id.trim();
        if id.is_empty() {
            return Err("script id is empty".to_string());
        }
        let mut scripts = self.lock();
        let mut candidate = scripts.clone();
        let previous_len = candidate.len();
        candidate.retain(|script| script.id != id);
        if candidate.len() == previous_len {
            return Ok(false);
        }
        persist(&self.path, &candidate)?;
        *scripts = candidate;
        Ok(true)
    }

    pub fn load_file(path: impl AsRef<Path>) -> Result<FilterScript, String> {
        let path = path.as_ref();
        let metadata = fs::metadata(path)
            .map_err(|error| format!("failed to read script file {}: {error}", path.display()))?;
        if metadata.len() > MAX_SOURCE_BYTES as u64 {
            return Err(format!(
                "script file {} exceeds the {MAX_SOURCE_BYTES} byte limit",
                path.display()
            ));
        }
        let source = fs::read_to_string(path)
            .map_err(|error| format!("failed to read script file {}: {error}", path.display()))?;
        let name = path
            .file_stem()
            .and_then(|name| name.to_str())
            .ok_or_else(|| format!("script file {} has no valid UTF-8 name", path.display()))?
            .trim()
            .to_string();
        let script = FilterScript {
            id: generate_id(),
            name,
            source,
            updated_at: now(),
            enabled: false,
        };
        validate_script(&script)?;
        Ok(script)
    }

    fn lock(&self) -> MutexGuard<'_, Vec<FilterScript>> {
        self.scripts
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_library(path: &Path) -> Result<Vec<FilterScript>, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => {
            return Err(format!(
                "failed to read script library {}: {error}",
                path.display()
            ))
        }
    };
    if bytes.len() as u64 > MAX_LIBRARY_BYTES {
        return Err(format!("script library {} is too large", path.display()));
    }
    let scripts: Vec<FilterScript> = serde_json::from_slice(&bytes)
        .map_err(|error| format!("failed to parse script library {}: {error}", path.display()))?;
    validate_library(&scripts)
        .map_err(|error| format!("invalid script library {}: {error}", path.display()))?;
    Ok(scripts)
}

fn validate_library(scripts: &[FilterScript]) -> Result<(), String> {
    if scripts.len() > MAX_SCRIPTS {
        return Err(format!("script library exceeds {MAX_SCRIPTS} entries"));
    }
    if scripts.iter().filter(|script| script.enabled).count() > 1 {
        return Err("script library cannot enable more than one script".to_string());
    }
    let mut ids = std::collections::HashSet::with_capacity(scripts.len());
    for script in scripts {
        validate_script(script)?;
        if script.id.is_empty() || script.updated_at.trim().is_empty() {
            return Err("persisted script id and updatedAt must not be empty".to_string());
        }
        if !ids.insert(&script.id) {
            return Err(format!("duplicate script id {}", script.id));
        }
    }
    Ok(())
}

fn validate_script(script: &FilterScript) -> Result<(), String> {
    if script.name.is_empty() {
        return Err("script name is empty".to_string());
    }
    if script.name.len() > MAX_NAME_BYTES {
        return Err(format!("script name exceeds {MAX_NAME_BYTES} bytes"));
    }
    if script.id.len() > MAX_ID_BYTES {
        return Err(format!("script id exceeds {MAX_ID_BYTES} bytes"));
    }
    if script.source.trim().is_empty() {
        return Err("script source is empty".to_string());
    }
    if script.source.len() > MAX_SOURCE_BYTES {
        return Err(format!("script source exceeds {MAX_SOURCE_BYTES} bytes"));
    }
    Ok(())
}

fn persist(path: &Path, scripts: &[FilterScript]) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(scripts)
        .map_err(|error| format!("failed to serialize script library: {error}"))?;
    if bytes.len() as u64 > MAX_LIBRARY_BYTES {
        return Err("script library exceeds the 32 MiB limit".to_string());
    }
    let parent = path
        .parent()
        .ok_or_else(|| format!("script library path {} has no parent", path.display()))?;
    fs::create_dir_all(parent).map_err(|error| {
        format!(
            "failed to create config directory {}: {error}",
            parent.display()
        )
    })?;
    let sequence = ID_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    let temporary = parent.join(format!(
        ".request-filter-scripts.{}.{}.tmp",
        std::process::id(),
        sequence
    ));
    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|error| format!("failed to create temporary script library: {error}"))?;
        file.write_all(&bytes)
            .map_err(|error| format!("failed to write temporary script library: {error}"))?;
        file.sync_all()
            .map_err(|error| format!("failed to sync temporary script library: {error}"))?;
        fs::rename(&temporary, path).map_err(|error| {
            format!(
                "failed to replace script library {}: {error}",
                path.display()
            )
        })?;
        Ok(())
    })();
    if write_result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    write_result
}

fn generate_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let sequence = ID_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    format!("script-{nanos:x}-{}-{sequence:x}", std::process::id())
}

fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
