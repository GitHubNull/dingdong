//! 会话配置模型：多会话字段集合（五种替换位置）、字段定义、方案与默认字段；激活全局唯一。

use serde::{Deserialize, Serialize};

pub const SESSION_CONFIG_VERSION: u32 = 1;
pub const MAX_SESSIONS: usize = 1_000;
pub const MAX_FIELDS_PER_SESSION: usize = 200;
pub const MAX_FIELD_DEFS: usize = 1_000;
pub const MAX_PLANS: usize = 500;
pub const MAX_DEFAULT_FIELDS: usize = 500;

fn default_true() -> bool {
    true
}

fn default_version() -> u32 {
    SESSION_CONFIG_VERSION
}

/// 字段替换位置；对应请求头与四类请求体。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionLocation {
    #[default]
    Header,
    BodyJson,
    BodyXml,
    BodyForm,
    BodyUrlencoded,
}

impl SessionLocation {
    pub fn label(self) -> &'static str {
        match self {
            Self::Header => "请求头",
            Self::BodyJson => "JSON 请求体",
            Self::BodyXml => "XML 请求体",
            Self::BodyForm => "Form 请求体",
            Self::BodyUrlencoded => "URL 编码请求体",
        }
    }

    pub fn key(self) -> &'static str {
        match self {
            Self::Header => "header",
            Self::BodyJson => "bodyJson",
            Self::BodyXml => "bodyXml",
            Self::BodyForm => "bodyForm",
            Self::BodyUrlencoded => "bodyUrlencoded",
        }
    }
}

/// 自动替换作用域：不限 / 目标域（Scope）/ 自定义 URL 前缀。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionScopeMode {
    #[default]
    None,
    TargetScope,
    Custom,
}

/// 自动替换生效的通道；重放器/攻击默认开，代理与权限测试默认关。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SessionModules {
    pub repeater: bool,
    pub intruder: bool,
    pub proxy: bool,
    pub authz: bool,
}

impl Default for SessionModules {
    fn default() -> Self {
        Self {
            repeater: true,
            intruder: true,
            proxy: false,
            authz: false,
        }
    }
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionScope {
    #[serde(default)]
    pub mode: SessionScopeMode,
    #[serde(default)]
    pub custom_prefixes: Vec<String>,
}

/// 会话内的单个替换字段：`name` 用于请求头，`path` 用于各类正文选址。
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionField {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub location: SessionLocation,
    #[serde(default)]
    pub path: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSession {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub group: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub active: bool,
    #[serde(default)]
    pub fields: Vec<SessionField>,
}

/// 可跨会话复用的全局字段定义；被方案按 ID 引用。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionFieldDef {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub field_name: String,
    #[serde(default)]
    pub position: SessionLocation,
    #[serde(default)]
    pub expression: String,
    #[serde(default)]
    pub remark: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

/// 会话方案：域名正则命中时优先采用其字段集合做自动解析。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPlan {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub domain_patterns: Vec<String>,
    #[serde(default)]
    pub field_ids: Vec<String>,
}

/// 自动解析兜底候选字段；`builtin` 条目由代码常量维护（稳定 id `builtin:<位置>:<表达式>`），
/// 保存时强制重置。方案可按 id 引用自定义或内置默认字段。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultField {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub location: SessionLocation,
    #[serde(default)]
    pub expression: String,
    #[serde(default)]
    pub builtin: bool,
    #[serde(default)]
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default = "default_true")]
    pub auto_replace: bool,
    #[serde(default)]
    pub modules: SessionModules,
    #[serde(default)]
    pub scope: SessionScope,
    #[serde(default)]
    pub sessions: Vec<UserSession>,
    #[serde(default)]
    pub field_defs: Vec<SessionFieldDef>,
    #[serde(default)]
    pub plans: Vec<SessionPlan>,
    #[serde(default)]
    pub default_fields: Vec<DefaultField>,
}

impl Default for SessionConfig {
    fn default() -> Self {
        Self {
            version: SESSION_CONFIG_VERSION,
            auto_replace: true,
            modules: SessionModules::default(),
            scope: SessionScope::default(),
            sessions: Vec::new(),
            field_defs: Vec::new(),
            plans: Vec::new(),
            default_fields: super::builtin::builtin_default_fields(),
        }
    }
}

#[cfg(test)]
#[path = "model_tests.rs"]
mod tests;
