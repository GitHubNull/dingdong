//! 环境变量 YAML 导入导出：兼容参考插件（burp-environment）的 args 格式并扩展多环境。

use std::collections::{HashMap, HashSet};

use serde::Serialize;
use uuid::Uuid;

pub use super::import_parse::{parse_yaml, ImportedEnvironment};
use super::model::{
    EnvAutoUpdate, EnvEnvironment, EnvScopes, EnvVarType, EnvVariable, EnvironmentConfig,
    EnvironmentMode, MAX_ENVIRONMENTS,
};

pub const EXPORT_VERSION: &str = "1.0";

#[derive(Debug, Serialize)]
struct ExportScopes {
    history: bool,
    repeater: bool,
    intruder: bool,
    authz: bool,
}

impl From<&EnvScopes> for ExportScopes {
    fn from(scopes: &EnvScopes) -> Self {
        Self {
            history: scopes.history,
            repeater: scopes.repeater,
            intruder: scopes.intruder,
            authz: scopes.authz,
        }
    }
}

#[derive(Debug, Serialize)]
struct ExportArg {
    id: String,
    name: String,
    #[serde(rename = "type")]
    var_type: &'static str,
    auto_update_type: &'static str,
    length: u32,
    default_value: String,
    value: String,
    script: String,
    enabled: bool,
    description: String,
    persistent: bool,
}

fn type_label(var_type: EnvVarType) -> &'static str {
    match var_type {
        EnvVarType::All => "ALL",
        EnvVarType::Text => "TEXT",
        EnvVarType::Number => "NUMBER",
    }
}

fn auto_update_label(kind: EnvAutoUpdate) -> &'static str {
    match kind {
        EnvAutoUpdate::None => "NONE",
        EnvAutoUpdate::Uuid => "UUID",
        EnvAutoUpdate::Timestamp => "TIMESTAMP",
        EnvAutoUpdate::Sha1OfTimestamp => "SHA1_OF_TIMESTAMP",
        EnvAutoUpdate::RandomNumber => "RANDOM_NUMBER",
        EnvAutoUpdate::RandomText => "RANDOM_TEXT",
        EnvAutoUpdate::IncrementNumber => "INCREMENT_NUMBER",
        EnvAutoUpdate::GoScript => "GO_SCRIPT",
    }
}

fn export_arg(variable: &EnvVariable) -> ExportArg {
    ExportArg {
        id: variable.id.clone(),
        name: variable.name.clone(),
        var_type: type_label(variable.var_type),
        auto_update_type: auto_update_label(variable.auto_update_type),
        length: variable.length,
        default_value: variable.default_value.clone(),
        value: variable.value.clone(),
        script: variable.script.clone(),
        enabled: variable.enabled,
        description: variable.description.clone(),
        persistent: variable.persistent,
    }
}

#[derive(Debug, Serialize)]
struct ExportEnvironment {
    id: String,
    name: String,
    variables: Vec<ExportArg>,
}

#[derive(Debug, Serialize)]
struct ExportFile {
    version: &'static str,
    exported_at: String,
    mode: &'static str,
    scopes: ExportScopes,
    args: Vec<ExportArg>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    environments: Vec<ExportEnvironment>,
    #[serde(skip_serializing_if = "Option::is_none")]
    active_environment_id: Option<String>,
}

pub fn export_yaml(config: &EnvironmentConfig) -> Result<String, String> {
    let file = ExportFile {
        version: EXPORT_VERSION,
        exported_at: chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        mode: match config.mode {
            EnvironmentMode::Simple => "simple",
            EnvironmentMode::Advanced => "advanced",
        },
        scopes: ExportScopes::from(&config.scopes),
        args: config.variables.iter().map(export_arg).collect(),
        environments: config
            .environments
            .iter()
            .map(|environment| ExportEnvironment {
                id: environment.id.clone(),
                name: environment.name.clone(),
                variables: environment.variables.iter().map(export_arg).collect(),
            })
            .collect(),
        active_environment_id: config.active_environment_id.clone(),
    };
    serde_yaml::to_string(&file).map_err(|error| format!("序列化环境变量 YAML 失败: {error}"))
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ImportOutcome {
    pub imported_args: usize,
    pub skipped_args: usize,
    pub imported_environments: usize,
    pub skipped_environments: usize,
}

/// 将导入内容合并进现有配置：同名变量/环境跳过；全部去 id 后由 normalize 重新分配。
pub fn merge_import(
    config: &mut EnvironmentConfig,
    mut imported: ImportedEnvironment,
    target_environment_id: Option<&str>,
) -> Result<ImportOutcome, String> {
    let mut outcome = ImportOutcome::default();
    let target_id = target_environment_id
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let mut destination = if let Some(target_id) = target_id {
        Some(
            config
                .environments
                .iter()
                .position(|environment| environment.id == target_id)
                .ok_or_else(|| format!("目标环境不存在: {target_id}"))?,
        )
    } else if config.mode == EnvironmentMode::Advanced {
        config
            .active_environment_id
            .as_ref()
            .and_then(|active| config.environments.iter().position(|env| &env.id == active))
    } else {
        None
    };
    if !imported.args.is_empty()
        && destination.is_none()
        && config.mode == EnvironmentMode::Advanced
        && config.environments.is_empty()
    {
        let id = Uuid::new_v4().to_string();
        config.environments.push(EnvEnvironment {
            id: id.clone(),
            name: "默认环境".to_string(),
            variables: Vec::new(),
        });
        config.active_environment_id = Some(id);
        destination = Some(config.environments.len() - 1);
    }
    let destination_vars = match destination {
        Some(index) => &mut config.environments[index].variables,
        None => &mut config.variables,
    };
    for mut variable in imported.args.drain(..) {
        if destination_vars
            .iter()
            .any(|existing| existing.name == variable.name)
        {
            outcome.skipped_args += 1;
            continue;
        }
        variable.id = String::new();
        destination_vars.push(variable);
        outcome.imported_args += 1;
    }

    let mut known_names: HashSet<String> = config
        .environments
        .iter()
        .map(|environment| environment.name.clone())
        .collect();
    let mut remap: HashMap<String, String> = HashMap::new();
    for mut environment in imported.environments {
        if !known_names.insert(environment.name.clone()) {
            outcome.skipped_environments += 1;
            continue;
        }
        if config.environments.len() >= MAX_ENVIRONMENTS {
            return Err(format!("环境数量不能超过 {MAX_ENVIRONMENTS} 个"));
        }
        let old_id = environment.id.clone();
        let new_id = if !old_id.is_empty()
            && !config
                .environments
                .iter()
                .any(|existing| existing.id == old_id)
        {
            old_id.clone()
        } else {
            Uuid::new_v4().to_string()
        };
        environment.id = new_id.clone();
        if !old_id.is_empty() {
            remap.insert(old_id, new_id);
        }
        for variable in &mut environment.variables {
            variable.id = String::new();
        }
        config.environments.push(environment);
        outcome.imported_environments += 1;
    }
    if config.active_environment_id.is_none() {
        let target = imported
            .active_environment_id
            .as_ref()
            .and_then(|old| remap.get(old).cloned())
            .or_else(|| config.environments.first().map(|env| env.id.clone()));
        if let Some(target) = target {
            config.active_environment_id = Some(target);
        }
    }
    config.normalize();
    config.validate()?;
    Ok(outcome)
}

#[cfg(test)]
#[path = "import_export_tests.rs"]
mod tests;
