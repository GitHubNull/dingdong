//! 环境变量配置分层加载：工程级覆盖用户级，写回当前生效层级。

use std::path::PathBuf;

use crate::utils::config_io::{load_yaml, read_yaml_file, write_yaml_atomic};

use super::model::{EnvironmentConfig, ENVIRONMENT_CONFIG_VERSION};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnvironmentSource {
    User,
    Project,
}

pub struct LoadedEnvironment {
    pub config: EnvironmentConfig,
    pub warning: Option<String>,
    pub source: Option<EnvironmentSource>,
}

pub struct EnvironmentStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
}

impl EnvironmentStore {
    pub fn new(user_path: impl Into<PathBuf>, project_path: Option<PathBuf>) -> Self {
        Self {
            user_path: user_path.into(),
            project_path,
        }
    }

    pub fn load(&self) -> LoadedEnvironment {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<serde_yaml::Value>(project_path, MAX_BYTES) {
                    Ok(Some(value)) => match parse_value(value) {
                        Ok(config) => {
                            return LoadedEnvironment {
                                config,
                                warning: None,
                                source: Some(EnvironmentSource::Project),
                            };
                        }
                        Err(error) => {
                            project_warning =
                                Some(format!("工程环境变量配置无效，已继承用户配置: {error}"));
                        }
                    },
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程环境变量配置读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml::<serde_yaml::Value>(&self.user_path, MAX_BYTES);
        let had_value = loaded.value.is_some();
        let (config, parse_warning) = match loaded.value.map(parse_value) {
            Some(Ok(config)) => (config, None),
            Some(Err(error)) => (
                EnvironmentConfig::default(),
                Some(format!("{error}; 已回退默认环境变量配置")),
            ),
            None => (EnvironmentConfig::default(), None),
        };
        let source = (had_value && parse_warning.is_none()).then_some(EnvironmentSource::User);
        let warning = combine(project_warning, combine(loaded.warning, parse_warning));
        LoadedEnvironment {
            config,
            warning,
            source,
        }
    }

    pub fn write_level(
        &self,
        source: EnvironmentSource,
        config: &EnvironmentConfig,
    ) -> Result<(), String> {
        let path = match source {
            EnvironmentSource::User => &self.user_path,
            EnvironmentSource::Project => self
                .project_path
                .as_ref()
                .ok_or_else(|| "当前没有生效的工程环境变量配置".to_string())?,
        };
        write_yaml_atomic(path, config)
    }
}

const MAX_BYTES: u64 = 32 * 1024 * 1024;

fn parse_value(value: serde_yaml::Value) -> Result<EnvironmentConfig, String> {
    let version = value
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > u64::from(ENVIRONMENT_CONFIG_VERSION) {
        return Err(format!(
            "环境变量配置版本 {version} 高于支持的 {ENVIRONMENT_CONFIG_VERSION}"
        ));
    }
    let mut config: EnvironmentConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析环境变量配置失败: {error}"))?;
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
