use std::path::PathBuf;
use std::sync::Arc;

use crate::project::manager::ProjectDirty;
use crate::utils::config_io::{
    load_yaml_or_legacy, read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES,
};

use super::legacy::{migrate_v1, LegacyRulesFile};
use super::rules::{InterceptConfig, RULES_VERSION};

pub struct InterceptConfigStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
    dirty: Option<Arc<ProjectDirty>>,
}

impl InterceptConfigStore {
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

    pub fn load(&self) -> (InterceptConfig, Option<String>) {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<serde_yaml::Value>(project_path, MAX_CONFIG_BYTES) {
                    Ok(Some(value)) => match parse_value(value) {
                        Ok((config, warning)) => return (config, warning),
                        Err(error) => {
                            project_warning =
                                Some(format!("工程拦截配置无效，已继承用户配置: {error}"));
                        }
                    },
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程拦截配置读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml_or_legacy::<serde_yaml::Value>(
            &self.user_path,
            &self.user_path.with_extension("json"),
            MAX_CONFIG_BYTES,
        );
        let result = loaded.value.map(parse_value);
        let (config, parse_warning) = match result {
            Some(Ok((config, warning))) => (config, warning),
            Some(Err(error)) => (
                InterceptConfig::default(),
                Some(format!("{error}; 已回退默认拦截配置")),
            ),
            None => (InterceptConfig::default(), None),
        };
        let warning = combine(project_warning, combine(loaded.warning, parse_warning));
        (config, warning)
    }

    pub fn save(&self, config: &InterceptConfig) -> Result<(), String> {
        let mut file = config.clone();
        file.version = RULES_VERSION;
        file.ensure_ids();
        file.validate()?;
        let target = self.project_path.as_deref().unwrap_or(&self.user_path);
        write_yaml_atomic(target, &file)?;
        if let Some(dirty) = &self.dirty {
            dirty.mark();
        }
        Ok(())
    }
}

fn parse_value(value: serde_yaml::Value) -> Result<(InterceptConfig, Option<String>), String> {
    let version = value
        .get("version")
        .and_then(|value| value.as_u64())
        .unwrap_or(0) as u32;
    let has_legacy_rules = value.get("rules").is_some();
    if has_legacy_rules || version == 1 {
        let legacy: LegacyRulesFile = serde_yaml::from_value(value)
            .map_err(|error| format!("解析旧版拦截规则失败: {error}"))?;
        let migration = migrate_v1(&legacy);
        let mut config = migration.config;
        config.ensure_ids();
        config.validate()?;
        return Ok((config, migration.warning));
    }
    if version > RULES_VERSION {
        return Err(format!("拦截配置版本 {version} 高于支持的 {RULES_VERSION}"));
    }
    let mut config: InterceptConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析拦截配置失败: {error}"))?;
    config.version = RULES_VERSION;
    config.ensure_ids();
    config.validate()?;
    Ok((config, None))
}

fn combine(first: Option<String>, second: Option<String>) -> Option<String> {
    match (first, second) {
        (Some(first), Some(second)) => Some(format!("{first}; {second}")),
        (Some(value), None) | (None, Some(value)) => Some(value),
        (None, None) => None,
    }
}

#[cfg(test)]
#[path = "config_store_tests.rs"]
mod tests;
