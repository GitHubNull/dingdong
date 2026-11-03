use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use super::config::TrafficConfig;

pub struct TrafficStore {
    path: PathBuf,
    state: Mutex<StoreState>,
}

struct StoreState {
    config: TrafficConfig,
    load_warning: Option<String>,
}

impl TrafficStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let (config, load_warning) = load_from_disk(&path);
        Self {
            path,
            state: Mutex::new(StoreState {
                config,
                load_warning,
            }),
        }
    }

    pub fn config(&self) -> TrafficConfig {
        self.lock().config.clone()
    }

    #[cfg(test)]
    pub fn load_warning(&self) -> Option<String> {
        self.lock().load_warning.clone()
    }

    /// 校验并原子替换磁盘配置，落盘成功后才发布到内存。
    pub fn replace(&self, config: TrafficConfig) -> Result<(), String> {
        let mut state = self.lock();
        config.validate()?;
        let serialized = serde_json::to_vec_pretty(&config)
            .map_err(|error| format!("序列化流量日志配置失败: {error}"))?;
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("创建配置目录 {} 失败: {error}", parent.display()))?;
        }
        let temporary = self.path.with_extension("json.tmp");
        if let Err(error) = fs::write(&temporary, serialized) {
            return Err(format!(
                "写入临时配置 {} 失败: {error}",
                temporary.display()
            ));
        }
        if let Err(error) = fs::rename(&temporary, &self.path) {
            let _ = fs::remove_file(&temporary);
            return Err(format!("替换配置 {} 失败: {error}", self.path.display()));
        }
        state.config = config;
        state.load_warning = None;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, StoreState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_from_disk(path: &Path) -> (TrafficConfig, Option<String>) {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => {
            return (TrafficConfig::default(), None);
        }
        Err(error) => {
            return (
                TrafficConfig::default(),
                Some(format!("读取 {} 失败: {error}", path.display())),
            );
        }
    };
    match serde_json::from_slice::<TrafficConfig>(&bytes) {
        Ok(config) => {
            let config = config.normalize_legacy();
            match config.validate() {
                Ok(()) => (config, None),
                Err(error) => (TrafficConfig::default(), Some(error)),
            }
        }
        Err(error) => (
            TrafficConfig::default(),
            Some(format!("解析 {} 失败: {error}", path.display())),
        ),
    }
}
