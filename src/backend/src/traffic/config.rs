use regex::Regex;
use serde::{Deserialize, Serialize};

pub const TRAFFIC_CONFIG_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrafficConfig {
    #[serde(default = "config_version")]
    pub version: u32,
    #[serde(default = "default_recording")]
    pub recording: bool,
    #[serde(default)]
    pub filter: CaptureFilter,
}

impl Default for TrafficConfig {
    fn default() -> Self {
        Self {
            version: TRAFFIC_CONFIG_VERSION,
            recording: true,
            filter: CaptureFilter::default(),
        }
    }
}

impl TrafficConfig {
    pub fn normalize_legacy(mut self) -> Self {
        self.filter = self.filter.normalize_legacy();
        self
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != TRAFFIC_CONFIG_VERSION {
            return Err(format!(
                "不支持的流量日志配置版本 {}，期望 {}",
                self.version, TRAFFIC_CONFIG_VERSION
            ));
        }
        self.filter.validate()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CaptureFilter {
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub plugin_name: String,
    #[serde(default)]
    pub methods: Vec<String>,
    #[serde(default)]
    pub host_include: String,
    #[serde(default)]
    pub host_exclude: String,
    #[serde(default)]
    pub path_include: String,
    #[serde(default)]
    pub path_exclude: String,
    #[serde(default)]
    pub extensions: Vec<String>,
    #[serde(default)]
    pub only_with_params: bool,
    #[serde(default)]
    pub request_body_contains: String,
    #[serde(default)]
    pub status_expression: String,
    #[serde(default)]
    pub mime_include: String,
    #[serde(default)]
    pub response_body_contains: String,
    #[serde(default)]
    pub only_with_response: bool,
}

impl CaptureFilter {
    /// 旧版本用 websocket 标记 WS 握手，来源归并后等价于 proxy。
    pub fn normalize_legacy(mut self) -> Self {
        if self.source == "websocket" {
            self.source = "proxy".to_string();
        }
        self
    }

    pub fn validate(&self) -> Result<(), String> {
        if !matches!(self.source.as_str(), "" | "proxy" | "replay" | "plugin") {
            return Err(format!("无效的来源筛选: {}", self.source));
        }
        for (label, pattern) in [
            ("路径包含", &self.path_include),
            ("路径排除", &self.path_exclude),
        ] {
            if pattern.trim().is_empty() {
                continue;
            }
            Regex::new(pattern).map_err(|error| format!("{label}正则无效: {error}"))?;
        }
        super::evaluate::parse_status_ranges(&self.status_expression)?;
        Ok(())
    }

    pub fn needs_response(&self) -> bool {
        !self.status_expression.trim().is_empty()
            || !self.mime_include.trim().is_empty()
            || !self.response_body_contains.trim().is_empty()
            || self.only_with_response
    }
}

const fn config_version() -> u32 {
    TRAFFIC_CONFIG_VERSION
}

const fn default_recording() -> bool {
    true
}
