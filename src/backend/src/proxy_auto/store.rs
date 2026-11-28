use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use crate::project::manager::ProjectDirty;
use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

use super::config::ProxyAutoConfig;

pub struct ProxyAutoStore {
    user_path: PathBuf,
    dirty: Option<Arc<ProjectDirty>>,
    state: Mutex<StoreState>,
}

struct StoreState {
    config: ProxyAutoConfig,
    load_warning: Option<String>,
    project_path: Option<PathBuf>,
}

impl ProxyAutoStore {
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
                load_warning,
                project_path,
            }),
        }
    }

    pub fn config(&self) -> ProxyAutoConfig {
        self.lock().config.clone()
    }

    #[cfg(test)]
    pub fn load_warning(&self) -> Option<String> {
        self.lock().load_warning.clone()
    }

    /// 校验并原子替换磁盘配置，落盘成功后才发布到内存。
    pub fn replace(&self, mut config: ProxyAutoConfig) -> Result<ProxyAutoConfig, String> {
        config.ensure_ids();
        config.validate()?;
        let mut state = self.lock();
        let target = state.project_path.as_deref().unwrap_or(&self.user_path);
        write_yaml_atomic(target, &config)
            .map_err(|error| format!("保存代理自动化配置失败: {error}"))?;
        state.config = config.clone();
        state.load_warning = None;
        if let Some(dirty) = &self.dirty {
            dirty.mark();
        }
        Ok(config)
    }

    pub fn switch_project(&self, project_path: Option<PathBuf>) -> Option<String> {
        let (config, warning) = load_from_disk(&self.user_path, project_path.as_deref());
        let mut state = self.lock();
        state.config = config;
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
        state.load_warning = warning.clone();
        warning
    }

    fn lock(&self) -> MutexGuard<'_, StoreState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_from_disk(
    user_path: &Path,
    project_path: Option<&Path>,
) -> (ProxyAutoConfig, Option<String>) {
    let mut project_warning = None;
    if let Some(project_path) = project_path {
        if project_path.exists() {
            match read_yaml_file::<ProxyAutoConfig>(project_path, MAX_CONFIG_BYTES) {
                Ok(Some(config)) => match config.validate() {
                    Ok(()) => return (config, None),
                    Err(error) => {
                        project_warning =
                            Some(format!("工程代理自动化配置无效，已继承用户配置: {error}"));
                    }
                },
                Ok(None) => {}
                Err(error) => {
                    project_warning = Some(format!(
                        "工程代理自动化配置读取失败，已继承用户配置: {error}"
                    ));
                }
            }
        }
    }
    let config = read_yaml_file::<ProxyAutoConfig>(user_path, MAX_CONFIG_BYTES)
        .map_err(|error| format!("代理自动化配置读取失败: {error}"))
        .ok()
        .flatten();
    match config {
        Some(config) => match config.validate() {
            Ok(()) => (config, project_warning),
            Err(error) => (ProxyAutoConfig::default(), Some(error)),
        },
        None => (ProxyAutoConfig::default(), project_warning),
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
