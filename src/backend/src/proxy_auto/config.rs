use regex::Regex;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::defaults::default_http_rules;

pub const PROXY_AUTO_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyAutoConfig {
    #[serde(default = "config_version")]
    pub version: u32,
    #[serde(default)]
    pub response_mods: ResponseMods,
    #[serde(default)]
    pub http_rules: Vec<HttpMatchReplaceRule>,
    #[serde(default)]
    pub http_only_in_scope: bool,
    #[serde(default)]
    pub ws_rules: Vec<WsMatchReplaceRule>,
    #[serde(default)]
    pub ws_only_in_scope: bool,
    #[serde(default)]
    pub tls_passthrough: Vec<TlsPassthroughEntry>,
    #[serde(default)]
    pub tls_auto_add_on_failure: bool,
    #[serde(default)]
    pub tls_apply_to_out_of_scope: bool,
    #[serde(default)]
    pub misc: MiscConfig,
}

fn config_version() -> u32 {
    PROXY_AUTO_VERSION
}

impl Default for ProxyAutoConfig {
    fn default() -> Self {
        Self {
            version: PROXY_AUTO_VERSION,
            response_mods: ResponseMods::default(),
            http_rules: default_http_rules(),
            http_only_in_scope: false,
            ws_rules: Vec::new(),
            ws_only_in_scope: false,
            tls_passthrough: Vec::new(),
            tls_auto_add_on_failure: false,
            tls_apply_to_out_of_scope: false,
            misc: MiscConfig::default(),
        }
    }
}

/// Burp Proxy settings > Miscellaneous 对齐项（默认值与 Burp 一致）。
/// keep-alive（network HTTP 节已有）与 Accept-Encoding（已全解码）不重复建模。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MiscConfig {
    #[serde(default)]
    pub http10_responses_to_client: bool,
    #[serde(default)]
    pub set_connection_close_on_response: bool,
    #[serde(default = "default_true")]
    pub set_connection_header_on_requests: bool,
    #[serde(default = "default_true")]
    pub strip_proxy_headers: bool,
    #[serde(default = "default_true")]
    pub strip_websocket_extensions: bool,
    #[serde(default)]
    pub unpack_requests: bool,
    #[serde(default = "default_true")]
    pub unpack_responses: bool,
    #[serde(default)]
    pub suppress_error_messages: bool,
    #[serde(default)]
    pub skip_proxy_history: bool,
    #[serde(default)]
    pub skip_proxy_history_out_of_scope: bool,
}

fn default_true() -> bool {
    true
}

impl Default for MiscConfig {
    fn default() -> Self {
        Self {
            http10_responses_to_client: false,
            set_connection_close_on_response: false,
            set_connection_header_on_requests: true,
            strip_proxy_headers: true,
            strip_websocket_extensions: true,
            unpack_requests: false,
            unpack_responses: true,
            suppress_error_messages: false,
            skip_proxy_history: false,
            skip_proxy_history_out_of_scope: false,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResponseMods {
    #[serde(default)]
    pub unhide_hidden_form_fields: bool,
    #[serde(default)]
    pub highlight_unhidden_fields: bool,
    #[serde(default)]
    pub enable_disabled_form_fields: bool,
    #[serde(default)]
    pub remove_input_length_limits: bool,
    #[serde(default)]
    pub remove_js_form_validation: bool,
    #[serde(default)]
    pub remove_all_javascript: bool,
    #[serde(default)]
    pub remove_object_tags: bool,
    #[serde(default)]
    pub convert_https_links_to_http: bool,
    #[serde(default)]
    pub remove_secure_cookie_flag: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HttpRuleItem {
    #[default]
    RequestHeader,
    RequestBody,
    ResponseHeader,
    ResponseBody,
    RequestParamName,
    RequestParamValue,
    RequestFirstLine,
}

impl HttpRuleItem {
    pub fn is_request_phase(self) -> bool {
        !matches!(self, Self::ResponseHeader | Self::ResponseBody)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchReplaceType {
    #[default]
    Literal,
    Regex,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WsDirection {
    #[default]
    ClientToServer,
    ServerToClient,
    Both,
}

impl WsDirection {
    pub fn matches(self, client_to_server: bool) -> bool {
        match self {
            Self::ClientToServer => client_to_server,
            Self::ServerToClient => !client_to_server,
            Self::Both => true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpMatchReplaceRule {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub item: HttpRuleItem,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub match_expression: String,
    #[serde(default)]
    pub replace_expression: String,
    #[serde(default)]
    pub match_type: MatchReplaceType,
    #[serde(default)]
    pub comment: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WsMatchReplaceRule {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub direction: WsDirection,
    #[serde(default)]
    pub match_expression: String,
    #[serde(default)]
    pub replace_expression: String,
    #[serde(default)]
    pub match_type: MatchReplaceType,
    #[serde(default)]
    pub comment: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TlsPassthroughEntry {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub host: String,
    /// 空字符串 = 全部端口。
    #[serde(default)]
    pub port: String,
    #[serde(default)]
    pub is_regex: bool,
}

fn ensure_id(id: &mut String) {
    if id.is_empty() {
        *id = Uuid::new_v4().to_string();
    }
}

impl ProxyAutoConfig {
    pub fn ensure_ids(&mut self) {
        for rule in &mut self.http_rules {
            ensure_id(&mut rule.id);
        }
        for rule in &mut self.ws_rules {
            ensure_id(&mut rule.id);
        }
        for entry in &mut self.tls_passthrough {
            ensure_id(&mut entry.id);
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != PROXY_AUTO_VERSION {
            return Err(format!(
                "不支持的代理自动化配置版本 {}，期望 {}",
                self.version, PROXY_AUTO_VERSION
            ));
        }
        for (index, rule) in self.http_rules.iter().enumerate() {
            let label = rule_label(&rule.name, index);
            if rule.match_type == MatchReplaceType::Regex && !rule.match_expression.is_empty() {
                Regex::new(&rule.match_expression)
                    .map_err(|error| format!("HTTP 规则{label}正则无效: {error}"))?;
            }
            if matches!(
                rule.item,
                HttpRuleItem::RequestParamName | HttpRuleItem::RequestParamValue
            ) && rule.match_expression.is_empty()
            {
                return Err(format!("HTTP 规则{label}匹配表达式不能为空"));
            }
            if rule.item == HttpRuleItem::RequestHeader && rule.match_expression.is_empty() {
                let replace = rule.replace_expression.trim();
                if replace.is_empty() || !replace.contains(':') {
                    return Err(format!(
                        "HTTP 规则{label}新增请求头时替换内容必须为「名称: 值」"
                    ));
                }
            }
        }
        for (index, rule) in self.ws_rules.iter().enumerate() {
            let label = rule_label("", index);
            if rule.match_type == MatchReplaceType::Regex {
                Regex::new(&rule.match_expression)
                    .map_err(|error| format!("WebSocket 规则{label}正则无效: {error}"))?;
            }
            if rule.match_expression.is_empty() {
                return Err(format!("WebSocket 规则{label}匹配表达式不能为空"));
            }
        }
        for (index, entry) in self.tls_passthrough.iter().enumerate() {
            let label = rule_label(&entry.host, index);
            if entry.host.trim().is_empty() {
                return Err(format!("TLS 直通条目{label}主机不能为空"));
            }
            if entry.is_regex {
                Regex::new(&entry.host)
                    .map_err(|error| format!("TLS 直通条目{label}正则无效: {error}"))?;
            }
            if !entry.port.is_empty() {
                entry
                    .port
                    .parse::<u16>()
                    .map_err(|_| format!("TLS 直通条目{label}端口无效: {}", entry.port))?;
            }
        }
        Ok(())
    }
}

fn rule_label(name: &str, index: usize) -> String {
    if name.trim().is_empty() {
        format!("（第 {} 条）", index + 1)
    } else {
        format!("「{}」", name)
    }
}

#[cfg(test)]
#[path = "config_tests.rs"]
mod tests;
