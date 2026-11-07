use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use super::error::ScopeError;
use super::model::ScopeConfig;

pub struct ScopeStore {
    path: PathBuf,
    state: Mutex<StoreState>,
}

struct StoreState {
    config: ScopeConfig,
    revision: u64,
    load_warning: Option<String>,
}

impl ScopeStore {
    /// Loads a config, falling back to defaults while retaining any warning.
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let (config, load_warning) = load_from_disk(&path);
        Self {
            path,
            state: Mutex::new(StoreState {
                config,
                revision: 0,
                load_warning,
            }),
        }
    }

    pub fn snapshot(&self) -> ScopeConfig {
        self.lock().config.clone()
    }

    pub fn revision(&self) -> u64 {
        self.lock().revision
    }

    #[cfg(test)]
    pub fn load_warning(&self) -> Option<String> {
        self.lock().load_warning.clone()
    }

    /// Validates and atomically replaces the config on disk before publishing it.
    pub fn replace(&self, config: ScopeConfig) -> Result<(), ScopeError> {
        let mut state = self.lock();
        config.validate()?;
        let serialized = serde_json::to_vec_pretty(&config)
            .map_err(|error| ScopeError::Serialization(error.to_string()))?;
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|error| {
                ScopeError::Io(format!("create directory {}: {error}", parent.display()))
            })?;
        }
        let temporary = self.path.with_extension("json.tmp");
        if let Err(error) = fs::write(&temporary, serialized) {
            return Err(ScopeError::Io(format!(
                "write temporary config {}: {error}",
                temporary.display()
            )));
        }
        if let Err(error) = fs::rename(&temporary, &self.path) {
            let _ = fs::remove_file(&temporary);
            return Err(ScopeError::Io(format!(
                "replace config {}: {error}",
                self.path.display()
            )));
        }
        state.config = config;
        state.revision = state.revision.saturating_add(1);
        state.load_warning = None;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, StoreState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_from_disk(path: &Path) -> (ScopeConfig, Option<String>) {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => {
            return (ScopeConfig::default(), None);
        }
        Err(error) => {
            return (
                ScopeConfig::default(),
                Some(format!("failed to read {}: {error}", path.display())),
            );
        }
    };
    match serde_json::from_slice::<ScopeConfig>(&bytes) {
        Ok(config) => match config.validate() {
            Ok(()) => (config, None),
            Err(error) => (ScopeConfig::default(), Some(error.to_string())),
        },
        Err(error) => (
            ScopeConfig::default(),
            Some(format!("failed to parse {}: {error}", path.display())),
        ),
    }
}
