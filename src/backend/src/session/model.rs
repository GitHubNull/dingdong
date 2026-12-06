//! 会话配置模型：多会话字段集合（五种替换位置）、字段定义、方案与默认字段；激活全局唯一。

use serde::{Deserialize, Serialize};
use uuid::Uuid;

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
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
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

/// 自动解析兜底候选字段；`builtin` 条目由代码常量维护，保存时强制重置。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultField {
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

impl SessionConfig {
    /// 补齐版本/ID/名称、清理禁用会话激活态、强制重置内置默认字段并裁剪空白。
    pub fn normalize(&mut self) {
        self.version = SESSION_CONFIG_VERSION;
        for (index, session) in self.sessions.iter_mut().enumerate() {
            if session.id.trim().is_empty() {
                session.id = Uuid::new_v4().to_string();
            }
            if session.name.trim().is_empty() {
                session.name = format!("会话 {}", index + 1);
            } else {
                session.name = session.name.trim().to_string();
            }
            session.description = session.description.trim().to_string();
            session.group = session.group.trim().to_string();
            if !session.enabled {
                session.active = false;
            }
            for field in &mut session.fields {
                field.name = field.name.trim().to_string();
                field.path = field.path.trim().to_string();
            }
        }
        for (index, def) in self.field_defs.iter_mut().enumerate() {
            if def.id.trim().is_empty() {
                def.id = Uuid::new_v4().to_string();
            }
            if def.field_name.trim().is_empty() {
                def.field_name = format!("字段 {}", index + 1);
            } else {
                def.field_name = def.field_name.trim().to_string();
            }
            def.expression = def.expression.trim().to_string();
            def.remark = def.remark.trim().to_string();
        }
        for (index, plan) in self.plans.iter_mut().enumerate() {
            if plan.id.trim().is_empty() {
                plan.id = Uuid::new_v4().to_string();
            }
            if plan.name.trim().is_empty() {
                plan.name = format!("方案 {}", index + 1);
            } else {
                plan.name = plan.name.trim().to_string();
            }
            plan.description = plan.description.trim().to_string();
            plan.domain_patterns = plan
                .domain_patterns
                .iter()
                .map(|pattern| pattern.trim().to_string())
                .filter(|pattern| !pattern.is_empty())
                .collect();
        }
        self.scope.custom_prefixes = self
            .scope
            .custom_prefixes
            .iter()
            .map(|prefix| prefix.trim().to_string())
            .filter(|prefix| !prefix.is_empty())
            .collect();
        let mut custom: Vec<DefaultField> = self
            .default_fields
            .drain(..)
            .filter(|field| !field.builtin)
            .map(|mut field| {
                field.name = field.name.trim().to_string();
                field.expression = field.expression.trim().to_string();
                field
            })
            .collect();
        let mut all = super::builtin::builtin_default_fields();
        all.append(&mut custom);
        self.default_fields = all;
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != SESSION_CONFIG_VERSION {
            return Err(format!(
                "会话配置版本 {} 高于支持的 {SESSION_CONFIG_VERSION}",
                self.version
            ));
        }
        if self.sessions.len() > MAX_SESSIONS {
            return Err(format!("会话数量超过上限 {MAX_SESSIONS}"));
        }
        let active_count = self
            .sessions
            .iter()
            .filter(|session| session.active && session.enabled)
            .count();
        if active_count > 1 {
            return Err("同一时间只能激活一个会话".to_string());
        }
        ensure_unique_ids(
            self.sessions.iter().map(|session| session.id.as_str()),
            "会话",
        )?;
        ensure_unique_ids(
            self.field_defs.iter().map(|def| def.id.as_str()),
            "字段定义",
        )?;
        ensure_unique_ids(self.plans.iter().map(|plan| plan.id.as_str()), "会话方案")?;
        if self.field_defs.len() > MAX_FIELD_DEFS {
            return Err(format!("字段定义数量超过上限 {MAX_FIELD_DEFS}"));
        }
        for (index, session) in self.sessions.iter().enumerate() {
            let label = format!("第 {} 个会话（{}）", index + 1, session.name);
            if session.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if session.fields.len() > MAX_FIELDS_PER_SESSION {
                return Err(format!("{label} 字段数量超过上限 {MAX_FIELDS_PER_SESSION}"));
            }
            for (field_index, field) in session.fields.iter().enumerate() {
                let field_label = format!("{label} 第 {} 个字段", field_index + 1);
                match field.location {
                    SessionLocation::Header => {
                        if field.name.trim().is_empty() {
                            return Err(format!("{field_label} 请求头名称不能为空"));
                        }
                    }
                    _ => {
                        if field.path.trim().is_empty() {
                            return Err(format!(
                                "{field_label}（{}）表达式不能为空",
                                field.location.label()
                            ));
                        }
                    }
                }
            }
        }
        for (index, def) in self.field_defs.iter().enumerate() {
            let label = format!("第 {} 个字段定义（{}）", index + 1, def.field_name);
            if def.field_name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if def.expression.trim().is_empty() {
                return Err(format!("{label} 表达式不能为空"));
            }
        }
        if self.plans.len() > MAX_PLANS {
            return Err(format!("会话方案数量超过上限 {MAX_PLANS}"));
        }
        let known_fields: std::collections::HashSet<&str> =
            self.field_defs.iter().map(|def| def.id.as_str()).collect();
        for (index, plan) in self.plans.iter().enumerate() {
            let label = format!("第 {} 个方案（{}）", index + 1, plan.name);
            if plan.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            for pattern in &plan.domain_patterns {
                regex::Regex::new(pattern)
                    .map_err(|error| format!("{label} 域名正则无效: {error}"))?;
            }
            for field_id in &plan.field_ids {
                if !known_fields.contains(field_id.as_str()) {
                    return Err(format!("{label} 引用了不存在的字段定义 {field_id}"));
                }
            }
        }
        let custom_count = self.default_fields.iter().filter(|f| !f.builtin).count();
        if custom_count > MAX_DEFAULT_FIELDS {
            return Err(format!("自定义默认字段数量超过上限 {MAX_DEFAULT_FIELDS}"));
        }
        for (index, field) in self.default_fields.iter().enumerate() {
            if field.builtin {
                continue;
            }
            let label = format!("第 {} 个自定义默认字段", index + 1);
            if field.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if field.expression.trim().is_empty() {
                return Err(format!("{label} 表达式不能为空"));
            }
        }
        Ok(())
    }
}

fn ensure_unique_ids<'a>(ids: impl Iterator<Item = &'a str>, label: &str) -> Result<(), String> {
    let mut seen = std::collections::HashSet::new();
    for id in ids {
        if id.trim().is_empty() {
            return Err(format!("{label} ID 不能为空"));
        }
        if !seen.insert(id) {
            return Err(format!("{label} ID 重复: {id}"));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "model_tests.rs"]
mod tests;
