//! 会话配置分层加载：工程级覆盖用户级。

use std::path::PathBuf;

use crate::utils::config_io::{load_yaml, read_yaml_file};

use super::model::{SessionConfig, SESSION_CONFIG_VERSION};

pub struct SessionStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
}

impl SessionStore {
    pub fn new(user_path: impl Into<PathBuf>, project_path: Option<PathBuf>) -> Self {
        Self {
            user_path: user_path.into(),
            project_path,
        }
    }

    pub fn load(&self) -> (SessionConfig, Option<String>) {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<serde_yaml::Value>(project_path, MAX_BYTES) {
                    Ok(Some(value)) => match parse_value(value) {
                        Ok(config) => return (config, None),
                        Err(error) => {
                            project_warning =
                                Some(format!("工程会话配置无效，已继承用户配置: {error}"));
                        }
                    },
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程会话配置读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml::<serde_yaml::Value>(&self.user_path, MAX_BYTES);
        let (config, parse_warning) = match loaded.value.map(parse_value) {
            Some(Ok(config)) => (config, None),
            Some(Err(error)) => (
                SessionConfig::default(),
                Some(format!("{error}; 已回退默认会话配置")),
            ),
            None => (SessionConfig::default(), None),
        };
        let warning = combine(project_warning, combine(loaded.warning, parse_warning));
        (config, warning)
    }
}

const MAX_BYTES: u64 = 32 * 1024 * 1024;

fn parse_value(value: serde_yaml::Value) -> Result<SessionConfig, String> {
    let version = value
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > u64::from(SESSION_CONFIG_VERSION) {
        return Err(format!(
            "会话配置版本 {version} 高于支持的 {SESSION_CONFIG_VERSION}"
        ));
    }
    let mut config: SessionConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析会话配置失败: {error}"))?;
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
