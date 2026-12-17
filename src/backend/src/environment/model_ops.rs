//! 环境变量配置归一化与校验。

use std::collections::HashSet;

use uuid::Uuid;

use super::model::{
    EnvAutoUpdate, EnvEnvironment, EnvVariable, EnvironmentConfig, EnvironmentMode,
    ENVIRONMENT_CONFIG_VERSION, MAX_ENVIRONMENTS, MAX_ENVIRONMENT_VARIABLES,
};
use super::script::MAX_SCRIPT_BYTES;
use super::values::is_decimal;

pub const MAX_RANDOM_LENGTH: u32 = 4096;
pub const MAX_VARIABLE_NAME_LEN: usize = 128;
pub const MAX_DESCRIPTION_LEN: usize = 1024;

pub fn is_valid_variable_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    if !(first.is_ascii_alphabetic() || first == b'_') {
        return false;
    }
    bytes.all(|b| b.is_ascii_alphanumeric() || b == b'_')
}

impl EnvironmentConfig {
    pub fn normalize(&mut self) {
        self.version = ENVIRONMENT_CONFIG_VERSION;
        for variable in &mut self.variables {
            normalize_variable(variable);
        }
        for (index, environment) in self.environments.iter_mut().enumerate() {
            if environment.id.trim().is_empty() {
                environment.id = Uuid::new_v4().to_string();
            } else {
                environment.id = environment.id.trim().to_string();
            }
            if environment.name.trim().is_empty() {
                environment.name = format!("环境 {}", index + 1);
            } else {
                environment.name = environment.name.trim().to_string();
            }
            for variable in &mut environment.variables {
                normalize_variable(variable);
            }
        }
        self.reconcile_active_environment();
    }

    pub fn reconcile_active_environment(&mut self) {
        let valid = self
            .active_environment_id
            .as_ref()
            .is_some_and(|id| self.environments.iter().any(|env| &env.id == id));
        if !valid {
            self.active_environment_id = self.environments.first().map(|env| env.id.clone());
        }
    }

    pub fn active_environment(&self) -> Option<&EnvEnvironment> {
        let id = self.active_environment_id.as_deref()?;
        self.environments.iter().find(|env| env.id == id)
    }

    pub fn effective_variables(&self) -> &[EnvVariable] {
        match self.mode {
            EnvironmentMode::Simple => &self.variables,
            EnvironmentMode::Advanced => self
                .active_environment()
                .map(|env| env.variables.as_slice())
                .unwrap_or(&[]),
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != ENVIRONMENT_CONFIG_VERSION {
            return Err(format!("不支持的环境变量配置版本: {}", self.version));
        }
        validate_variable_list("变量", &self.variables)?;
        if self.environments.len() > MAX_ENVIRONMENTS {
            return Err(format!("环境数量不能超过 {MAX_ENVIRONMENTS} 个"));
        }
        let mut env_ids = HashSet::new();
        let mut all_ids = HashSet::new();
        for variable in &self.variables {
            all_ids.insert(variable.id.as_str());
        }
        for environment in &self.environments {
            if environment.name.trim().is_empty() {
                return Err("环境名称不能为空".to_string());
            }
            if environment.name.chars().count() > MAX_VARIABLE_NAME_LEN {
                return Err(format!(
                    "环境名称长度不能超过 {MAX_VARIABLE_NAME_LEN} 个字符"
                ));
            }
            if !env_ids.insert(environment.id.as_str()) {
                return Err(format!("环境 ID 重复: {}", environment.id));
            }
            let label = format!("环境「{}」", environment.name);
            validate_variable_list(&label, &environment.variables)?;
            for variable in &environment.variables {
                if !all_ids.insert(variable.id.as_str()) {
                    return Err(format!(
                        "变量 ID 重复: {}（{} / {}）",
                        variable.id, label, variable.name
                    ));
                }
            }
        }
        if let Some(active) = &self.active_environment_id {
            if !self.environments.iter().any(|env| &env.id == active) {
                return Err("当前激活环境不存在".to_string());
            }
        }
        Ok(())
    }
}

fn normalize_variable(variable: &mut EnvVariable) {
    variable.name = variable.name.trim().to_string();
    variable.description = variable.description.trim().to_string();
    if variable.id.trim().is_empty() {
        variable.id = Uuid::new_v4().to_string();
    } else {
        variable.id = variable.id.trim().to_string();
    }
    if variable.length == 0 {
        variable.length = 16;
    }
}

fn validate_variable_list(label: &str, variables: &[EnvVariable]) -> Result<(), String> {
    if variables.len() > MAX_ENVIRONMENT_VARIABLES {
        return Err(format!(
            "{label}数量不能超过 {MAX_ENVIRONMENT_VARIABLES} 个"
        ));
    }
    let mut names = HashSet::new();
    for variable in variables {
        let name = variable.name.as_str();
        if name.is_empty() {
            return Err(format!("{label}存在空变量名"));
        }
        if name.len() > MAX_VARIABLE_NAME_LEN {
            return Err(format!(
                "{label}变量名「{name}」长度不能超过 {MAX_VARIABLE_NAME_LEN} 个字符"
            ));
        }
        if !is_valid_variable_name(name) {
            return Err(format!(
                "{label}变量名「{name}」无效：仅允许字母、数字、下划线，且须以字母或下划线开头"
            ));
        }
        if !names.insert(name) {
            return Err(format!("{label}变量名重复：{name}"));
        }
        if variable.description.chars().count() > MAX_DESCRIPTION_LEN {
            return Err(format!(
                "{label}变量「{name}」描述长度不能超过 {MAX_DESCRIPTION_LEN} 个字符"
            ));
        }
        if variable.auto_update_type.needs_length()
            && (variable.length == 0 || variable.length > MAX_RANDOM_LENGTH)
        {
            return Err(format!(
                "{label}变量「{name}」长度须在 1–{MAX_RANDOM_LENGTH} 之间"
            ));
        }
        if variable.auto_update_type == EnvAutoUpdate::IncrementNumber {
            let value = variable.value.as_str();
            if !value.trim().is_empty() && !is_decimal(value) {
                return Err(format!("{label}变量「{name}」当前值不是有效十进制数字"));
            }
            let fallback = variable.default_value.as_str();
            if !fallback.trim().is_empty() && !is_decimal(fallback) {
                return Err(format!("{label}变量「{name}」默认值不是有效十进制数字"));
            }
        }
        if variable.auto_update_type == EnvAutoUpdate::GoScript {
            if variable.script.trim().is_empty() {
                return Err(format!("{label}变量「{name}」缺少 Go 脚本"));
            }
            if variable.script.len() > MAX_SCRIPT_BYTES {
                return Err(format!(
                    "{label}变量「{name}」Go 脚本超过 {} KiB 上限",
                    MAX_SCRIPT_BYTES / 1024
                ));
            }
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "model_ops_tests.rs"]
mod tests;
