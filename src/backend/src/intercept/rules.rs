use regex::Regex;
use serde::{Deserialize, Serialize};

pub const RULES_VERSION: u32 = 2;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BooleanOperator {
    #[default]
    And,
    Or,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchType {
    DomainName,
    IpAddress,
    Protocol,
    HttpMethod,
    #[default]
    Url,
    FileExtension,
    CookieName,
    CookieValue,
    AnyHeader,
    Body,
    ParamName,
    ParamValue,
    ContentTypeHeader,
    ListenerPort,
    StatusCode,
    Request,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchRelationship {
    #[default]
    Matches,
    DoesNotMatch,
    InTargetScope,
    WasModified,
    WasIntercepted,
}

impl MatchRelationship {
    pub fn requires_condition(self) -> bool {
        matches!(self, Self::Matches | Self::DoesNotMatch)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RulePhase {
    Request,
    Response,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InterceptHttpRule {
    #[serde(default)]
    pub id: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub operator: BooleanOperator,
    #[serde(default)]
    pub match_type: MatchType,
    #[serde(default)]
    pub relationship: MatchRelationship,
    #[serde(default)]
    pub condition: String,
}

impl InterceptHttpRule {
    pub fn label(&self, index: usize) -> String {
        if self.id.trim().is_empty() {
            format!("第 {} 条", index + 1)
        } else {
            format!("第 {} 条（{}）", index + 1, self.id)
        }
    }

    pub fn validate(&self, index: usize, phase: RulePhase) -> Result<(), String> {
        if !self.enabled {
            return Ok(());
        }
        let label = self.label(index);
        if matches!(
            self.relationship,
            MatchRelationship::WasModified | MatchRelationship::WasIntercepted
        ) {
            if self.match_type != MatchType::Request {
                return Err(format!(
                    "{label}：Was modified / Was intercepted 只能用于 Request 匹配类型"
                ));
            }
            return Ok(());
        }
        if self.relationship == MatchRelationship::InTargetScope {
            if self.match_type != MatchType::Url {
                return Err(format!("{label}：Is in target scope 只能用于 URL 匹配类型"));
            }
            return Ok(());
        }
        if self.match_type == MatchType::Request {
            return Err(format!(
                "{label}：Request 匹配类型只能搭配 Was modified / Was intercepted"
            ));
        }
        if self.match_type == MatchType::StatusCode && phase == RulePhase::Request {
            return Err(format!("{label}：请求规则不支持状态码匹配"));
        }
        if self.condition.trim().is_empty() {
            return Err(format!("{label}：匹配条件不能为空"));
        }
        if let Err(error) = Regex::new(&self.condition) {
            return Err(format!("{label}：正则无效（{error}）"));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleSection {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub rules: Vec<InterceptHttpRule>,
}

impl Default for RuleSection {
    fn default() -> Self {
        Self {
            enabled: true,
            rules: Vec::new(),
        }
    }
}

impl RuleSection {
    pub fn validate(&self, phase: RulePhase) -> Result<(), String> {
        for (index, rule) in self.rules.iter().enumerate() {
            rule.validate(index, phase)?;
        }
        Ok(())
    }

    pub fn ensure_ids(&mut self, prefix: &str) {
        for (index, rule) in self.rules.iter_mut().enumerate() {
            if rule.id.trim().is_empty() {
                rule.id = format!("{prefix}-{}", index + 1);
            }
        }
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WsInterceptConfig {
    #[serde(default = "default_true")]
    pub intercept_client_to_server: bool,
    #[serde(default = "default_true")]
    pub intercept_server_to_client: bool,
    #[serde(default)]
    pub only_in_scope: bool,
}

impl Default for WsInterceptConfig {
    fn default() -> Self {
        Self {
            intercept_client_to_server: true,
            intercept_server_to_client: true,
            only_in_scope: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditingConfig {
    #[serde(default = "default_true")]
    pub update_content_length_on_request: bool,
    #[serde(default = "default_true")]
    pub update_content_length_on_response: bool,
}

impl Default for EditingConfig {
    fn default() -> Self {
        Self {
            update_content_length_on_request: true,
            update_content_length_on_response: true,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum InterceptStartupMode {
    #[default]
    Disable,
    Enable,
    Restore,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InterceptConfig {
    #[serde(default = "config_version")]
    pub version: u32,
    #[serde(default)]
    pub request: RuleSection,
    #[serde(default = "default_response_section")]
    pub response: RuleSection,
    #[serde(default)]
    pub websocket: WsInterceptConfig,
    #[serde(default)]
    pub editing: EditingConfig,
    /// 启动时的默认拦截状态（对标 Burp Proxy settings）。
    #[serde(default)]
    pub startup: InterceptStartupMode,
}

impl Default for InterceptConfig {
    fn default() -> Self {
        Self {
            version: RULES_VERSION,
            request: RuleSection::default(),
            response: default_response_section(),
            websocket: WsInterceptConfig::default(),
            editing: EditingConfig::default(),
            startup: InterceptStartupMode::Disable,
        }
    }
}

impl InterceptConfig {
    pub fn validate(&self) -> Result<(), String> {
        self.request.validate(RulePhase::Request)?;
        self.response.validate(RulePhase::Response)?;
        Ok(())
    }

    pub fn ensure_ids(&mut self) {
        self.request.ensure_ids("request");
        self.response.ensure_ids("response");
    }
}

fn config_version() -> u32 {
    RULES_VERSION
}

fn default_response_section() -> RuleSection {
    RuleSection {
        enabled: false,
        rules: Vec::new(),
    }
}

#[cfg(test)]
#[path = "rules_tests.rs"]
mod tests;
