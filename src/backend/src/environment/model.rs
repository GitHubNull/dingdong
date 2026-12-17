//! 环境变量配置模型：简洁模式（扁平变量表）与高级模式（多命名环境）。

use serde::{Deserialize, Serialize};

pub const ENVIRONMENT_CONFIG_VERSION: u32 = 1;
pub const MAX_ENVIRONMENT_VARIABLES: usize = 1000;
pub const MAX_ENVIRONMENTS: usize = 200;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EnvironmentMode {
    #[default]
    Simple,
    Advanced,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EnvVarType {
    #[default]
    All,
    Text,
    Number,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EnvAutoUpdate {
    #[default]
    None,
    Uuid,
    Timestamp,
    Sha1OfTimestamp,
    RandomNumber,
    RandomText,
    IncrementNumber,
    GoScript,
}

impl EnvAutoUpdate {
    pub fn needs_length(self) -> bool {
        matches!(self, Self::RandomNumber | Self::RandomText)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EnvScopes {
    pub history: bool,
    pub repeater: bool,
    pub intruder: bool,
    pub authz: bool,
}

impl Default for EnvScopes {
    fn default() -> Self {
        Self {
            history: true,
            repeater: true,
            intruder: false,
            authz: false,
        }
    }
}

fn default_true() -> bool {
    true
}

fn default_length() -> u32 {
    16
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvVariable {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default, rename = "type")]
    pub var_type: EnvVarType,
    #[serde(default)]
    pub auto_update_type: EnvAutoUpdate,
    #[serde(default = "default_length")]
    pub length: u32,
    #[serde(default)]
    pub default_value: String,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub script: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub persistent: bool,
}

impl Default for EnvVariable {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            var_type: EnvVarType::All,
            auto_update_type: EnvAutoUpdate::None,
            length: default_length(),
            default_value: String::new(),
            value: String::new(),
            script: String::new(),
            description: String::new(),
            enabled: true,
            persistent: true,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvEnvironment {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub variables: Vec<EnvVariable>,
}

fn default_version() -> u32 {
    ENVIRONMENT_CONFIG_VERSION
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub mode: EnvironmentMode,
    #[serde(default)]
    pub scopes: EnvScopes,
    #[serde(default)]
    pub variables: Vec<EnvVariable>,
    #[serde(default)]
    pub environments: Vec<EnvEnvironment>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_environment_id: Option<String>,
}

impl Default for EnvironmentConfig {
    fn default() -> Self {
        Self {
            version: ENVIRONMENT_CONFIG_VERSION,
            mode: EnvironmentMode::Simple,
            scopes: EnvScopes::default(),
            variables: Vec::new(),
            environments: Vec::new(),
            active_environment_id: None,
        }
    }
}
