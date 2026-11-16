//! Mock 配置分层存储：工程级覆盖用户级，保存写当前有效层级。

use std::path::PathBuf;
use std::sync::Arc;

use crate::project::manager::ProjectDirty;
use crate::utils::config_io::{load_yaml_or_legacy, read_yaml_file, write_yaml_atomic};

use super::model::{MockConfig, MOCK_CONFIG_VERSION};

pub struct MockStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
    dirty: Option<Arc<ProjectDirty>>,
}

impl MockStore {
    pub fn new(
        user_path: impl Into<PathBuf>,
        project_path: Option<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        Self {
            user_path: user_path.into(),
            project_path,
            dirty,
        }
    }

    pub fn load(&self) -> (MockConfig, Option<String>) {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<serde_yaml::Value>(project_path, MAX_BYTES) {
                    Ok(Some(value)) => match parse_value(value) {
                        Ok(config) => return (config, None),
                        Err(error) => {
                            project_warning =
                                Some(format!("工程 Mock 配置无效，已继承用户配置: {error}"));
                        }
                    },
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程 Mock 配置读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml_or_legacy::<serde_yaml::Value>(
            &self.user_path,
            &self.user_path.with_extension("json"),
            MAX_BYTES,
        );
        let (config, parse_warning) = match loaded.value.map(parse_value) {
            Some(Ok(config)) => (config, None),
            Some(Err(error)) => (
                MockConfig::default(),
                Some(format!("{error}; 已回退默认 Mock 配置")),
            ),
            None => (MockConfig::default(), None),
        };
        let warning = combine(project_warning, combine(loaded.warning, parse_warning));
        (config, warning)
    }

    pub fn save(&self, config: &MockConfig) -> Result<MockConfig, String> {
        let mut file = config.clone();
        file.normalize();
        file.validate()?;
        let target = self.project_path.as_deref().unwrap_or(&self.user_path);
        write_yaml_atomic(target, &file)?;
        if let Some(dirty) = &self.dirty {
            dirty.mark();
        }
        Ok(file)
    }
}

const MAX_BYTES: u64 = 32 * 1024 * 1024;

fn parse_value(value: serde_yaml::Value) -> Result<MockConfig, String> {
    let version = value
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > u64::from(MOCK_CONFIG_VERSION) {
        return Err(format!(
            "Mock 配置版本 {version} 高于支持的 {MOCK_CONFIG_VERSION}"
        ));
    }
    let mut config: MockConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析 Mock 配置失败: {error}"))?;
    config.normalize();
    config.validate()?;
    Ok(config)
}

fn combine(first: Option<String>, second: Option<String>) -> Option<String> {
    match (first, second) {
        (Some(first), Some(second)) => Some(format!("{first}; {second}")),
        (Some(value), None) | (None, Some(value)) => Some(value),
        (None, None) => None,
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
