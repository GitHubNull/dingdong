//! API 去重：对标 repeaterManger DedupConfig/ApiDedupEngine。
//! 链式匹配：启用配置按 priority 升序，首个成功提取非空键的配置胜出，全部失败回退 PATH。
//! 运行时增量去重（processedKeys）+ 批量前置去重（keepPolicy）。

use serde::{Deserialize, Serialize};

use super::api_extract::{self, ExtractInput};
use super::api_rule::ApiRule;

/// 去重策略。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DedupStrategy {
    /// 按 URL 路径
    #[default]
    Path,
    /// 按 API 提取规则计算值
    Api,
    /// JSON Body 字段值
    JsonBodyField,
    /// XML Body 节点值
    XmlBodyField,
    /// urlencoded 表单字段值
    FormField,
    /// URL 查询参数值
    UrlParam,
}

impl DedupStrategy {
    pub fn from_str(text: &str) -> Self {
        match text {
            "API" => Self::Api,
            "JSON_BODY_FIELD" => Self::JsonBodyField,
            "XML_BODY_FIELD" => Self::XmlBodyField,
            "FORM_FIELD" => Self::FormField,
            "URL_PARAM" => Self::UrlParam,
            _ => Self::Path,
        }
    }

    /// 该策略是否需要表达式。
    pub fn needs_expression(self) -> bool {
        matches!(
            self,
            Self::JsonBodyField | Self::XmlBodyField | Self::FormField | Self::UrlParam
        )
    }
}

/// 重复请求的保留策略。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DedupKeepPolicy {
    /// 保留第一条
    #[default]
    First,
    /// 保留最后一条
    Last,
    /// 保留中间条（偶数取偏后）
    Middle,
}

impl DedupKeepPolicy {
    pub fn from_str(text: &str) -> Self {
        match text {
            "LAST" => Self::Last,
            "MIDDLE" => Self::Middle,
            _ => Self::First,
        }
    }
}

/// 去重配置（authz_dedup_configs 表；storage=global 同步用户级 YAML）。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DedupConfig {
    #[serde(default)]
    pub id: i64,
    #[serde(default)]
    pub strategy: String,
    #[serde(default)]
    pub expression: String,
    #[serde(default)]
    pub keep_policy: String,
    #[serde(default = "default_priority")]
    pub priority: i64,
    #[serde(default = "default_true")]
    pub enabled: bool,
    /// global = 用户级 YAML 跨工程；project = 工程 DB
    #[serde(default = "default_storage")]
    pub storage: String,
    #[serde(default)]
    pub created_at: String,
}

fn default_priority() -> i64 {
    10
}

fn default_true() -> bool {
    true
}

fn default_storage() -> String {
    "project".to_string()
}

impl Default for DedupConfig {
    fn default() -> Self {
        Self {
            id: 0,
            strategy: "PATH".to_string(),
            expression: String::new(),
            keep_policy: "FIRST".to_string(),
            priority: 10,
            enabled: true,
            storage: "project".to_string(),
            created_at: String::new(),
        }
    }
}

impl DedupConfig {
    pub fn strategy_enum(&self) -> DedupStrategy {
        DedupStrategy::from_str(&self.strategy)
    }

    pub fn keep_policy_enum(&self) -> DedupKeepPolicy {
        DedupKeepPolicy::from_str(&self.keep_policy)
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.strategy_enum().needs_expression() && self.expression.trim().is_empty() {
            return Err("当前去重策略需要填写表达式/字段名".to_string());
        }
        if !(1..=100).contains(&self.priority) {
            return Err("优先级必须在 1~100 之间".to_string());
        }
        if self.storage != "global" && self.storage != "project" {
            return Err(format!("未知存储类型: {}", self.storage));
        }
        Ok(())
    }
}

/// 去重键计算输入（请求拆解）。
pub struct DedupInput<'a> {
    pub url: &'a str,
    pub headers: &'a str,
    pub body: &'a [u8],
    pub content_type: Option<&'a str>,
}

/// 单配置计算去重键；失败返回 None。
pub fn compute_key_with(
    config: &DedupConfig,
    input: &DedupInput,
    rules: &[ApiRule],
) -> Option<String> {
    match config.strategy_enum() {
        DedupStrategy::Path => Some(url_path(input.url)),
        DedupStrategy::Api => Some(api_extract::extract_api(
            &ExtractInput::from_url_parts(input.url, input.headers, input.body, input.content_type),
            rules,
        )),
        DedupStrategy::JsonBodyField => {
            if !is_content_type(input.content_type, "json") {
                return None;
            }
            let text = std::str::from_utf8(input.body).ok()?;
            crate::session::json_path::get_value(text, config.expression.trim())
        }
        DedupStrategy::XmlBodyField => {
            if !is_content_type(input.content_type, "xml") {
                return None;
            }
            let text = std::str::from_utf8(input.body).ok()?;
            crate::session::xml_read::get_value(text, config.expression.trim())
        }
        DedupStrategy::FormField => {
            if !is_content_type(input.content_type, "x-www-form-urlencoded") {
                return None;
            }
            form_value(input.body, config.expression.trim())
        }
        DedupStrategy::UrlParam => {
            let query = input.url.split_once('?')?.1;
            form_value(query.as_bytes(), config.expression.trim())
        }
    }
}

/// 链式计算：启用的配置按 priority 升序，首个非空键胜出；全部失败回退 PATH。
/// 返回 (键, 生效保留策略)。
pub fn compute_key(
    configs: &[DedupConfig],
    input: &DedupInput,
    rules: &[ApiRule],
) -> (String, DedupKeepPolicy) {
    let mut enabled: Vec<&DedupConfig> = configs.iter().filter(|config| config.enabled).collect();
    enabled.sort_by_key(|config| config.priority);
    for config in &enabled {
        if let Some(key) = compute_key_with(config, input, rules) {
            if !key.is_empty() {
                return (key, config.keep_policy_enum());
            }
        }
    }
    let policy = enabled
        .first()
        .map_or(DedupKeepPolicy::First, |config| config.keep_policy_enum());
    (url_path(input.url), policy)
}

/// 批量前置去重：按键分组保序，每组按保留策略取一条，返回保留的下标。
pub fn deduplicate_indices(keys: &[String], policy: DedupKeepPolicy) -> Vec<usize> {
    let mut groups: std::collections::HashMap<&str, Vec<usize>> = std::collections::HashMap::new();
    let mut order: Vec<&str> = Vec::new();
    for (index, key) in keys.iter().enumerate() {
        let entry = groups.entry(key.as_str()).or_insert_with(|| {
            order.push(key.as_str());
            Vec::new()
        });
        entry.push(index);
    }
    let mut kept = Vec::new();
    for key in order {
        let group = &groups[key];
        let picked = match policy {
            DedupKeepPolicy::First => group[0],
            DedupKeepPolicy::Last => group[group.len() - 1],
            DedupKeepPolicy::Middle => group[group.len() / 2],
        };
        kept.push(picked);
    }
    kept
}

/// 提取 URL 路径部分（去 query/fragment；解析失败从原始串截取，兜底 "/"）。
fn url_path(url: &str) -> String {
    if let Ok(parsed) = url::Url::parse(url) {
        return parsed.path().to_string();
    }
    let without_query = url.split(['?', '#']).next().unwrap_or(url);
    if without_query.is_empty() {
        "/".to_string()
    } else {
        without_query.to_string()
    }
}

/// urlencoded 串取字段值（URL 解码）。
fn form_value(data: &[u8], name: &str) -> Option<String> {
    let text = std::str::from_utf8(data).ok()?;
    for (key, value) in url::form_urlencoded::parse(text.as_bytes()) {
        if key == name {
            return Some(value.into_owned());
        }
    }
    None
}

fn is_content_type(content_type: Option<&str>, needle: &str) -> bool {
    content_type
        .map(|value| value.to_ascii_lowercase().contains(needle))
        .unwrap_or(false)
}
