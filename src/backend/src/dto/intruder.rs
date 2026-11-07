use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use super::intruder_settings::{
    AttackResultsConfig, AutoPauseConfig, ErrorHandlingConfig, GrepPayloadsConfig, HttpConfig,
    MatchKind, RedirectsConfig, RequestHeadersConfig,
};
use crate::replay::parse::replay_body_bytes;

pub const MAX_PAYLOAD_SET_SIZE: usize = 20_000;
pub const MAX_ATTACK_REQUESTS: usize = 200_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AttackType {
    Sniper,
    BatteringRam,
    Pitchfork,
    ClusterBomb,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntruderPosition {
    /// `raw`（干净模板 UTF-8 字节偏移）| `method` | `url` | `body` | `header:<Name>`
    /// `raw` 为当前前端使用的唯一位置模式；其余字段位置仅作旧配置兼容。
    pub field: String,
    pub start: usize,
    pub end: usize,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayloadSetConfig {
    pub kind: PayloadKind,
    pub config: serde_json::Value,
    #[serde(default)]
    pub processing: Vec<ProcessingRule>,
    /// Payload encoding：对这些字符做百分号编码（None=不额外编码）。
    #[serde(default)]
    pub url_encode_chars: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PayloadKind {
    SimpleList,
    Numbers,
    Dates,
    BruteForcer,
    NullPayloads,
    CaseModification,
    CharacterSubstitution,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ProcessingRuleType {
    Prefix,
    Suffix,
    Replace,
    Urlencode,
    Base64encode,
    Base64decode,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingRule {
    #[serde(rename = "type")]
    pub rule_type: ProcessingRuleType,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default = "default_rule_enabled")]
    pub enabled: bool,
}

fn default_rule_enabled() -> bool {
    true
}

/// 请求间隔模式：固定 / 随机 / 递增。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DelayMode {
    #[default]
    Fixed,
    Random,
    Increment,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcePool {
    #[serde(default)]
    pub name: Option<String>,
    pub concurrency: usize,
    pub delay_ms: u64,
    #[serde(default)]
    pub delay_mode: DelayMode,
    /// increment 模式下每请求递增的毫秒数。
    #[serde(default)]
    pub increment_step_ms: u64,
    /// 命中 throttle_statuses 时自动加倍延迟。
    #[serde(default)]
    pub auto_throttle: bool,
    #[serde(default)]
    pub throttle_statuses: Vec<u16>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrepExtractRule {
    /// 提取列名（前端结果表动态列展示）。
    pub name: String,
    pub regex: String,
    pub group: usize,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrepConfig {
    #[serde(default, rename = "match")]
    pub match_: Vec<String>,
    #[serde(default)]
    pub extract: Vec<GrepExtractRule>,
    #[serde(default)]
    pub match_type: MatchKind,
    #[serde(default)]
    pub case_sensitive: bool,
    #[serde(default)]
    pub exclude_http_headers: bool,
    /// 捕获文本截断长度（None=不截断）。
    #[serde(default)]
    pub max_capture_length: Option<usize>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntruderBaseRequest {
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub body_base64: Option<String>,
}

impl IntruderBaseRequest {
    pub fn body_bytes(&self) -> Result<Vec<u8>, String> {
        let value = serde_json::json!({
            "body": self.body,
            "body_base64": self.body_base64,
        });
        replay_body_bytes(&value)
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntruderRunConfig {
    pub attack_id: String,
    pub attack_type: AttackType,
    pub base_request: IntruderBaseRequest,
    /// 干净模板文本（无 §）；存在时位置走 raw 模板字节路径。
    #[serde(default)]
    pub template_text: Option<String>,
    pub positions: Vec<IntruderPosition>,
    pub payload_sets: Vec<PayloadSetConfig>,
    pub resource_pool: ResourcePool,
    pub grep: GrepConfig,
    #[serde(default)]
    pub request_headers: RequestHeadersConfig,
    #[serde(default)]
    pub error_handling: ErrorHandlingConfig,
    #[serde(default)]
    pub attack_results: AttackResultsConfig,
    #[serde(default)]
    pub auto_pause: AutoPauseConfig,
    #[serde(default)]
    pub grep_payloads: GrepPayloadsConfig,
    #[serde(default)]
    pub redirects: RedirectsConfig,
    #[serde(default)]
    pub http: HttpConfig,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IntruderResultRow {
    pub index: usize,
    pub payloads: Vec<String>,
    pub status_code: i64,
    pub length: usize,
    pub duration_ms: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    pub matches: Vec<bool>,
    pub extracts: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub payload_hits: Vec<bool>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_baseline: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub request_base64: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub auto_pause: bool,
    pub response_headers: HashMap<String, String>,
    pub response_body_base64: String,
}

fn is_false(value: &bool) -> bool {
    !*value
}
