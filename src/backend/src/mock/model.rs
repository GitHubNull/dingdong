//! Mock 配置模型：规则匹配条件与三种响应来源（静态 / Go 脚本 / 转发上游）。

use std::collections::BTreeMap;
use std::str::FromStr;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::hyper::header::{HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const MOCK_CONFIG_VERSION: u32 = 1;
pub const DEFAULT_SCRIPT_TIMEOUT_MS: u64 = 30_000;
pub const DEFAULT_MAX_RULES: usize = 1_000;
pub const MAX_RULES_LIMIT: usize = 5_000;
pub const MAX_SCRIPT_BYTES: usize = 128 * 1024;
pub const MAX_RESPONSE_BODY_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_DELAY_MS: u64 = 60_000;
pub const MIN_SCRIPT_TIMEOUT_MS: u64 = 1_000;
pub const MAX_SCRIPT_TIMEOUT_MS: u64 = 120_000;

fn default_true() -> bool {
    true
}

fn default_version() -> u32 {
    MOCK_CONFIG_VERSION
}

fn default_timeout() -> u64 {
    DEFAULT_SCRIPT_TIMEOUT_MS
}

fn default_max_rules() -> usize {
    DEFAULT_MAX_RULES
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MockMatchType {
    #[default]
    Equals,
    Contains,
    Regex,
    StartsWith,
    EndsWith,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_timeout")]
    pub script_timeout_ms: u64,
    #[serde(default = "default_max_rules")]
    pub max_rules: usize,
    #[serde(default)]
    pub rules: Vec<MockRule>,
}

impl Default for MockConfig {
    fn default() -> Self {
        Self {
            version: MOCK_CONFIG_VERSION,
            enabled: true,
            script_timeout_ms: DEFAULT_SCRIPT_TIMEOUT_MS,
            max_rules: DEFAULT_MAX_RULES,
            rules: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockRule {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub priority: i32,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub match_type: MockMatchType,
    #[serde(default)]
    pub pattern: String,
    #[serde(default)]
    pub response: MockResponse,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum MockResponse {
    #[serde(rename_all = "camelCase")]
    Static {
        #[serde(default = "default_status")]
        status: u16,
        #[serde(default)]
        headers: BTreeMap<String, String>,
        #[serde(default, rename = "bodyBase64")]
        body_base64: String,
        #[serde(default)]
        delay_ms: u64,
    },
    #[serde(rename_all = "camelCase")]
    Script {
        #[serde(default)]
        source: String,
        #[serde(default)]
        delay_ms: u64,
    },
    #[serde(rename_all = "camelCase")]
    Forward {
        #[serde(default)]
        host: String,
        #[serde(default)]
        port: u16,
        #[serde(default)]
        use_ssl: bool,
    },
}

fn default_status() -> u16 {
    200
}

impl Default for MockResponse {
    fn default() -> Self {
        Self::Static {
            status: 200,
            headers: BTreeMap::new(),
            body_base64: String::new(),
            delay_ms: 0,
        }
    }
}

impl MockResponse {
    pub fn delay_ms(&self) -> u64 {
        match self {
            Self::Static { delay_ms, .. } | Self::Script { delay_ms, .. } => *delay_ms,
            Self::Forward { .. } => 0,
        }
    }
}

impl MockConfig {
    /// 补齐版本/ID/名称并裁剪用户输入空白；在加载与保存前调用。
    pub fn normalize(&mut self) {
        self.version = MOCK_CONFIG_VERSION;
        for (index, rule) in self.rules.iter_mut().enumerate() {
            if rule.id.trim().is_empty() {
                rule.id = Uuid::new_v4().to_string();
            }
            if rule.name.trim().is_empty() {
                rule.name = format!("规则 {}", index + 1);
            } else {
                rule.name = rule.name.trim().to_string();
            }
            rule.method = rule.method.trim().to_string();
            rule.pattern = rule.pattern.trim().to_string();
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != MOCK_CONFIG_VERSION {
            return Err(format!(
                "Mock 配置版本 {} 高于支持的 {MOCK_CONFIG_VERSION}",
                self.version
            ));
        }
        if !(MIN_SCRIPT_TIMEOUT_MS..=MAX_SCRIPT_TIMEOUT_MS).contains(&self.script_timeout_ms) {
            return Err(format!(
                "脚本超时需在 {MIN_SCRIPT_TIMEOUT_MS}–{MAX_SCRIPT_TIMEOUT_MS} ms 之间"
            ));
        }
        if !(1..=MAX_RULES_LIMIT).contains(&self.max_rules) {
            return Err(format!("规则上限需在 1–{MAX_RULES_LIMIT} 之间"));
        }
        if self.rules.len() > self.max_rules {
            return Err(format!(
                "规则数量 {} 超过上限 {}",
                self.rules.len(),
                self.max_rules
            ));
        }
        let mut seen = std::collections::HashSet::new();
        for rule in &self.rules {
            if !seen.insert(rule.id.as_str()) {
                return Err(format!("Mock 规则 ID 重复: {}", rule.id));
            }
        }
        for (index, rule) in self.rules.iter().enumerate() {
            rule.validate(index)?;
        }
        Ok(())
    }
}

impl MockRule {
    fn label(&self, index: usize) -> String {
        format!("第 {} 条（{}）", index + 1, self.name)
    }

    fn validate(&self, index: usize) -> Result<(), String> {
        let label = self.label(index);
        if self.name.trim().is_empty() {
            return Err(format!("{label} 规则名称不能为空"));
        }
        if !self.enabled {
            // 禁用规则允许保留未完成内容，但仍限制体积，避免工程文件失控。
            self.response.validate_limits(&label)?;
            return Ok(());
        }
        if self.pattern.trim().is_empty() {
            return Err(format!("{label} 匹配表达式不能为空"));
        }
        if self.match_type == MockMatchType::Regex {
            super::matcher::compile_pattern(&self.pattern)
                .map_err(|error| format!("{label} 正则无效: {error}"))?;
        }
        self.response.validate(&label)
    }
}

impl MockResponse {
    pub fn body_bytes(&self) -> Result<Vec<u8>, String> {
        match self {
            Self::Static { body_base64, .. } => STANDARD
                .decode(body_base64)
                .map_err(|error| format!("响应正文 Base64 无效: {error}")),
            Self::Script { .. } => Ok(Vec::new()),
            Self::Forward { .. } => Ok(Vec::new()),
        }
    }

    /// 禁用规则也适用的体积/编码限制，避免工程配置失控。
    fn validate_limits(&self, label: &str) -> Result<(), String> {
        if self.delay_ms() > MAX_DELAY_MS {
            return Err(format!("{label} 延迟不能超过 {MAX_DELAY_MS} ms"));
        }
        match self {
            Self::Static { body_base64, .. } => {
                let body = STANDARD
                    .decode(body_base64)
                    .map_err(|error| format!("{label} 响应正文 Base64 无效: {error}"))?;
                if body.len() > MAX_RESPONSE_BODY_BYTES {
                    return Err(format!(
                        "{label} 响应正文超过 {} MiB",
                        MAX_RESPONSE_BODY_BYTES / (1024 * 1024)
                    ));
                }
            }
            Self::Script { source, .. } => {
                if source.len() > MAX_SCRIPT_BYTES {
                    return Err(format!("{label} 脚本超过 128 KiB"));
                }
            }
            Self::Forward { .. } => {}
        }
        Ok(())
    }

    fn validate(&self, label: &str) -> Result<(), String> {
        self.validate_limits(label)?;
        match self {
            Self::Static {
                status, headers, ..
            } => {
                if !(100..=599).contains(status) {
                    return Err(format!("{label} 状态码需在 100–599 之间"));
                }
                validate_headers(headers, label)?;
            }
            Self::Script { source, .. } => {
                if source.trim().is_empty() {
                    return Err(format!("{label} Go 脚本不能为空"));
                }
            }
            Self::Forward { host, port, .. } => {
                if host.trim().is_empty() {
                    return Err(format!("{label} 转发主机不能为空"));
                }
                if *port == 0 {
                    return Err(format!("{label} 转发端口需在 1–65535 之间"));
                }
                forward_authority(host, *port)
                    .map_err(|error| format!("{label} 转发目标无效: {error}"))?;
            }
        }
        Ok(())
    }
}

fn validate_headers(headers: &BTreeMap<String, String>, label: &str) -> Result<(), String> {
    for (name, value) in headers {
        HeaderName::from_str(name)
            .map_err(|error| format!("{label} 响应头名称 {name} 无效: {error}"))?;
        HeaderValue::from_str(value)
            .map_err(|error| format!("{label} 响应头 {name} 的值无效: {error}"))?;
    }
    Ok(())
}

/// `host:port` 形式的 authority；IPv6 需以方括号书写（如 `[::1]`）。
pub fn forward_authority(host: &str, port: u16) -> Result<String, String> {
    let host = host.trim();
    if host.is_empty() {
        return Err("主机不能为空".to_string());
    }
    if host.contains('/') {
        return Err("主机不能包含路径".to_string());
    }
    let authority = format!("{host}:{port}");
    format!("http://{authority}/")
        .parse::<hudsucker::hyper::Uri>()
        .map(|_| authority)
        .map_err(|error| format!("authority 无效: {error}"))
}

#[cfg(test)]
#[path = "model_tests.rs"]
mod tests;
