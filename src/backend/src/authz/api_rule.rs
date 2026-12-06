//! API 提取规则模型：对标 repeaterManger ApiExtractionRule/ApiRuleSource/ApiRuleMethod。
//! 工程规则存项目 DB（正数 id）；全局规则存用户级 YAML（加载时分配负数 id）。

use serde::{Deserialize, Serialize};

/// 提取源。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ApiRuleSource {
    /// URL 路径
    #[default]
    UrlPath,
    /// URL 查询参数串
    UrlQuery,
    /// 请求头
    Header,
    /// 请求体
    Body,
}

impl ApiRuleSource {
    pub fn from_str(text: &str) -> Self {
        match text {
            "URL_QUERY" => Self::UrlQuery,
            "HEADER" => Self::Header,
            "BODY" => Self::Body,
            _ => Self::UrlPath,
        }
    }
}

/// 提取方法。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ApiRuleMethod {
    /// 正则（有捕获组取 group(1)，否则 group(0)）
    #[default]
    Regex,
    /// 子串截取 "START,END"（END 支持负倒数与 END 关键字）
    Substr,
    /// 简化 JSONPath（仅 BODY）
    JsonPath,
    /// 简化 XPath 子集（仅 BODY，`//a/b` 与 `//@attr`）
    XPath,
}

impl ApiRuleMethod {
    pub fn from_str(text: &str) -> Self {
        match text {
            "SUBSTR" => Self::Substr,
            "JSON_PATH" => Self::JsonPath,
            "XPATH" => Self::XPath,
            _ => Self::Regex,
        }
    }

    /// 方法是否适用于来源（对标参考：非 BODY 仅支持 REGEX/SUBSTR）。
    pub fn allowed_for(self, source: ApiRuleSource) -> bool {
        match source {
            ApiRuleSource::Body => true,
            _ => matches!(self, Self::Regex | Self::Substr),
        }
    }
}

/// API 提取规则（api_extraction_rules 表 + 全局 YAML）。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiRule {
    /// 工程规则为正数；全局 YAML 规则加载后分配负数 id
    #[serde(default)]
    pub id: i64,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub expression: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_priority")]
    pub priority: i64,
    #[serde(default)]
    pub remark: String,
    /// true = 持久化到用户级全局 YAML，跨工程共享
    #[serde(default)]
    pub global: bool,
    #[serde(default)]
    pub created_at: String,
}

fn default_true() -> bool {
    true
}

fn default_priority() -> i64 {
    1
}

impl Default for ApiRule {
    fn default() -> Self {
        Self {
            id: 0,
            name: String::new(),
            source: "URL_PATH".to_string(),
            method: "REGEX".to_string(),
            expression: String::new(),
            enabled: true,
            priority: 1,
            remark: String::new(),
            global: false,
            created_at: String::new(),
        }
    }
}

impl ApiRule {
    pub fn source_enum(&self) -> ApiRuleSource {
        ApiRuleSource::from_str(&self.source)
    }

    pub fn method_enum(&self) -> ApiRuleMethod {
        ApiRuleMethod::from_str(&self.method)
    }

    /// 有效：表达式非空且方法适用于来源。
    pub fn is_valid(&self) -> bool {
        !self.expression.trim().is_empty() && self.method_enum().allowed_for(self.source_enum())
    }

    /// 合并去重键（source|method|expression，对标参考）。
    pub fn dedup_key(&self) -> String {
        format!("{}|{}|{}", self.source, self.method, self.expression)
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.expression.trim().is_empty() {
            return Err("匹配表达式不能为空".to_string());
        }
        if !self.method_enum().allowed_for(self.source_enum()) {
            return Err("提取方法不适用于所选来源".to_string());
        }
        if !(1..=999).contains(&self.priority) {
            return Err("优先级必须在 1~999 之间".to_string());
        }
        if self.method_enum() == ApiRuleMethod::Regex {
            regex::Regex::new(self.expression.trim())
                .map_err(|error| format!("正则表达式无效: {error}"))?;
        }
        Ok(())
    }
}

/// 合并规则列表（工程 + 全局），按去重键去重后按 (priority, id) 升序。
pub fn merge_rules(project: Vec<ApiRule>, global: Vec<ApiRule>) -> Vec<ApiRule> {
    let mut seen = std::collections::HashSet::new();
    let mut merged = Vec::new();
    for rule in project.into_iter().chain(global) {
        if seen.insert(rule.dedup_key()) {
            merged.push(rule);
        }
    }
    merged.sort_by_key(|rule| (rule.priority, rule.id));
    merged
}
