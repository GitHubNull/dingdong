//! 流水线配置分层加载：工程级覆盖用户级，写回当前生效层级（与 environment 同构）。

use std::path::PathBuf;

use crate::utils::config_io::{load_yaml, read_yaml_file};

use super::model::{PipelineConfig, PIPELINE_CONFIG_VERSION};

pub struct LoadedPipeline {
    pub config: PipelineConfig,
    pub warning: Option<String>,
}

pub struct PipelineStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
}

impl PipelineStore {
    pub fn new(user_path: impl Into<PathBuf>, project_path: Option<PathBuf>) -> Self {
        Self {
            user_path: user_path.into(),
            project_path,
        }
    }

    pub fn load(&self) -> LoadedPipeline {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<serde_yaml::Value>(project_path, MAX_BYTES) {
                    Ok(Some(value)) => match parse_value(value) {
                        Ok((config, notices)) => {
                            return LoadedPipeline {
                                config,
                                warning: combine_notices(notices),
                            };
                        }
                        Err(error) => {
                            project_warning =
                                Some(format!("工程流水线配置无效，已继承用户配置: {error}"));
                        }
                    },
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程流水线配置读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml::<serde_yaml::Value>(&self.user_path, MAX_BYTES);
        let (config, notices, parse_warning) = match loaded.value.map(parse_value) {
            Some(Ok((config, notices))) => (config, notices, None),
            Some(Err(error)) => (
                PipelineConfig::default(),
                Vec::new(),
                Some(format!("{error}; 已回退默认流水线配置")),
            ),
            None => (PipelineConfig::default(), Vec::new(), None),
        };
        let warning = combine(
            project_warning,
            combine(
                loaded.warning,
                combine(parse_warning, combine_notices(notices)),
            ),
        );
        LoadedPipeline { config, warning }
    }
}

const MAX_BYTES: u64 = 32 * 1024 * 1024;

fn parse_value(value: serde_yaml::Value) -> Result<(PipelineConfig, Vec<String>), String> {
    let version = value
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > u64::from(PIPELINE_CONFIG_VERSION) {
        return Err(format!(
            "流水线配置版本 {version} 高于支持的 {PIPELINE_CONFIG_VERSION}"
        ));
    }
    let mut config: PipelineConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析流水线配置失败: {error}"))?;
    config.normalize();
    // 旧配置迁移：同钩子多张启用图保留首张并提示，而不是整份加载失败。
    let notices = config.enforce_single_enabled_per_hook();
    config.validate()?;
    Ok((config, notices))
}

fn combine_notices(notices: Vec<String>) -> Option<String> {
    if notices.is_empty() {
        None
    } else {
        Some(notices.join("；"))
    }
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
