use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use crate::project::manager::ProjectDirty;
use crate::utils::config_io::{load_yaml, read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

use super::error::ScopeError;
use super::model::ScopeConfig;

pub struct ScopeStore {
    user_path: PathBuf,
    dirty: Option<Arc<ProjectDirty>>,
    state: Mutex<StoreState>,
}

struct StoreState {
    config: ScopeConfig,
    revision: u64,
    load_warning: Option<String>,
    project_path: Option<PathBuf>,
}

impl ScopeStore {
    #[cfg(test)]
    pub fn load(path: impl Into<PathBuf>) -> Self {
        Self::load_layered(path.into(), None, None)
    }

    pub fn load_layered(
        user_path: impl Into<PathBuf>,
        project_path: Option<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        let user_path = user_path.into();
        let (config, load_warning) = load_from_disk(&user_path, project_path.as_deref());
        Self {
            user_path,
            dirty,
            state: Mutex::new(StoreState {
                config,
                revision: 0,
                load_warning,
                project_path,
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
        let target = state.project_path.as_deref().unwrap_or(&self.user_path);
        write_yaml_atomic(target, &config)
            .map_err(|error| ScopeError::Io(format!("保存目标域配置失败: {error}")))?;
        state.config = config;
        state.revision = state.revision.saturating_add(1);
        state.load_warning = None;
        if let Some(dirty) = &self.dirty {
            dirty.mark();
        }
        Ok(())
    }

    pub fn switch_project(&self, project_path: Option<PathBuf>) -> Option<String> {
        let (config, warning) = load_from_disk(&self.user_path, project_path.as_deref());
        let mut state = self.lock();
        state.config = config;
        state.revision = state.revision.saturating_add(1);
        state.load_warning = warning.clone();
        state.project_path = project_path;
        warning
    }

    /// 从磁盘重载当前有效层级（用户/工程配置文件变化后刷新运行时快照）。
    pub fn reload(&self) -> Option<String> {
        let project_path = self.lock().project_path.clone();
        let (config, warning) = load_from_disk(&self.user_path, project_path.as_deref());
        let mut state = self.lock();
        state.config = config;
        state.revision = state.revision.saturating_add(1);
        state.load_warning = warning.clone();
        warning
    }

    fn lock(&self) -> MutexGuard<'_, StoreState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_from_disk(user_path: &Path, project_path: Option<&Path>) -> (ScopeConfig, Option<String>) {
    let mut project_warning = None;
    if let Some(project_path) = project_path {
        if project_path.exists() {
            match read_yaml_file::<ScopeConfig>(project_path, MAX_CONFIG_BYTES) {
                Ok(Some(config)) => match config.validate() {
                    Ok(()) => return (config, None),
                    Err(error) => {
                        project_warning =
                            Some(format!("工程目标域配置无效，已继承用户配置: {error}"));
                    }
                },
                Ok(None) => {}
                Err(error) => {
                    project_warning =
                        Some(format!("工程目标域配置读取失败，已继承用户配置: {error}"));
                }
            }
        }
    }
    let loaded = load_yaml::<ScopeConfig>(user_path, MAX_CONFIG_BYTES);
    let warning = match (project_warning, loaded.warning) {
        (Some(project), Some(user)) => Some(format!("{project}; {user}")),
        (Some(project), None) => Some(project),
        (None, Some(user)) => Some(user),
        (None, None) => None,
    };
    match loaded.value {
        Some(config) => match config.validate() {
            Ok(()) => (config, warning),
            Err(error) => (
                ScopeConfig::default(),
                Some(format!("{error}; 已回退默认目标域配置")),
            ),
        },
        None => (ScopeConfig::default(), warning),
    }
}
