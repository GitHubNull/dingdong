//! 入侵器攻击设置契约（Burp Intruder Settings 对标）。
//! 所有字段带 serde 默认值，旧版前端/旧持久化 JSON 缺字段时反序列化不报错。

use serde::{Deserialize, Serialize};

/// 表达式匹配方式：字面量 / 正则（grep-match 与 auto-pause 共用）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchKind {
    #[default]
    SimpleString,
    Regex,
}

fn default_true() -> bool {
    true
}

fn default_retries() -> u32 {
    3
}

fn default_retry_pause_ms() -> u64 {
    2_000
}

/// Request headers：攻击期间是否自动维护请求头。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestHeadersConfig {
    /// reqwest 发送时自动重算正文长度，契约字段（实现恒为正确重算）。
    #[serde(default = "default_true")]
    pub update_content_length: bool,
    /// 为每个变体请求注入 `Connection: close`。
    #[serde(default = "default_true")]
    pub set_connection: bool,
}

impl Default for RequestHeadersConfig {
    fn default() -> Self {
        Self {
            update_content_length: true,
            set_connection: true,
        }
    }
}

/// Error handling：网络错误重试策略。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorHandlingConfig {
    #[serde(default = "default_retries")]
    pub retries: u32,
    #[serde(default = "default_retry_pause_ms")]
    pub retry_pause_ms: u64,
}

impl Default for ErrorHandlingConfig {
    fn default() -> Self {
        Self {
            retries: default_retries(),
            retry_pause_ms: default_retry_pause_ms(),
        }
    }
}

/// Attack results：结果收集策略。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttackResultsConfig {
    /// 结果行携带原始请求报文（Base64）。
    #[serde(default)]
    pub store_requests: bool,
    /// 结果行携带响应正文（Base64）。
    #[serde(default = "default_true")]
    pub store_responses: bool,
    /// 攻击开始前先发送未修改的 baseline 请求（index=0）。
    #[serde(default = "default_true")]
    pub baseline: bool,
}

impl Default for AttackResultsConfig {
    fn default() -> Self {
        Self {
            store_requests: false,
            store_responses: true,
            baseline: true,
        }
    }
}

/// Auto-pause 触发模式：表达式出现 / 表达式缺失。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AutoPauseMode {
    /// 任一表达式出现在响应中即暂停。
    #[default]
    Appears,
    /// 所有表达式都不在响应中（即首个缺失）时暂停。
    Missing,
}

/// Auto-pause：命中表达式时自动暂停攻击。
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoPauseConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub mode: AutoPauseMode,
    #[serde(default)]
    pub expressions: Vec<String>,
    #[serde(default)]
    pub match_type: MatchKind,
    #[serde(default)]
    pub case_sensitive: bool,
}

/// Grep-Payloads：标记结果中回显了所提交 payload 的行。
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrepPayloadsConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub case_sensitive: bool,
    #[serde(default)]
    pub exclude_http_headers: bool,
    /// true=直接匹配提交的 payload；false=先按 payload encoding 字符集编码后再匹配。
    #[serde(default)]
    pub match_pre_url_encoded: bool,
}

/// 重定向策略。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RedirectPolicyKind {
    Never,
    OnSite,
    InScope,
    #[default]
    Always,
}

/// Redirections：攻击期间的重定向处理。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RedirectsConfig {
    #[serde(default)]
    pub policy: RedirectPolicyKind,
    /// 占位契约：v1.13 依赖请求头中的显式 Cookie，不自动处理重定向 Set-Cookie。
    #[serde(default)]
    pub process_cookies: bool,
}

impl Default for RedirectsConfig {
    fn default() -> Self {
        Self {
            policy: RedirectPolicyKind::Always,
            process_cookies: false,
        }
    }
}

/// HTTP 连接设置。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpConfig {
    /// 是否覆盖项目级 HTTP 设置（false 时用下方默认值）。
    #[serde(default, rename = "override")]
    pub override_: bool,
    /// HTTP/1.1 连接复用（false 时禁用空闲连接池化）。
    #[serde(default = "default_true")]
    pub reuse_http1_connections: bool,
    /// 优先 HTTP/2（reqwest 默认 ALPN 已优先 h2，近似实现）。
    #[serde(default)]
    pub prefer_http2: bool,
}

impl Default for HttpConfig {
    fn default() -> Self {
        Self {
            override_: false,
            reuse_http1_connections: true,
            prefer_http2: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_json_without_new_fields_deserializes_with_defaults() {
        let json = serde_json::json!({
            "concurrency": 4,
            "delayMs": 100,
        });
        let pool: super::super::intruder::ResourcePool = serde_json::from_value(json).unwrap();
        assert_eq!(pool.concurrency, 4);
        assert_eq!(pool.delay_ms, 100);
        assert_eq!(pool.delay_mode, super::super::intruder::DelayMode::Fixed);
        assert!(!pool.auto_throttle);
        assert!(pool.throttle_statuses.is_empty());
    }

    #[test]
    fn run_config_old_json_deserializes_with_default_settings() {
        let json = serde_json::json!({
            "attackId": "a1",
            "attackType": "sniper",
            "baseRequest": {"method": "GET", "url": "https://example.com/"},
            "positions": [{"field": "url", "start": 8, "end": 10}],
            "payloadSets": [{
                "kind": "simpleList",
                "config": {"items": ["x"]},
                "processing": []
            }],
            "resourcePool": {"concurrency": 2, "delayMs": 0},
            "grep": {"match": ["err"], "extract": []},
        });
        let cfg: super::super::intruder::IntruderRunConfig = serde_json::from_value(json).unwrap();
        assert!(cfg.request_headers.update_content_length);
        assert!(cfg.request_headers.set_connection);
        assert_eq!(cfg.error_handling.retries, 3);
        assert_eq!(cfg.error_handling.retry_pause_ms, 2_000);
        assert!(cfg.attack_results.baseline);
        assert!(!cfg.attack_results.store_requests);
        assert!(!cfg.auto_pause.enabled);
        assert!(!cfg.grep_payloads.enabled);
        assert_eq!(cfg.redirects.policy, RedirectPolicyKind::Always);
        assert!(cfg.http.reuse_http1_connections);
    }

    #[test]
    fn settings_round_trip_with_explicit_values() {
        let json = serde_json::json!({
            "enabled": true,
            "mode": "missing",
            "expressions": ["ok"],
            "matchType": "regex",
            "caseSensitive": true,
        });
        let cfg: AutoPauseConfig = serde_json::from_value(json).unwrap();
        assert_eq!(cfg.mode, AutoPauseMode::Missing);
        assert_eq!(cfg.match_type, MatchKind::Regex);
        assert!(cfg.case_sensitive);

        let redirects: RedirectsConfig =
            serde_json::from_value(serde_json::json!({"policy": "onSite"})).unwrap();
        assert_eq!(redirects.policy, RedirectPolicyKind::OnSite);
    }
}
