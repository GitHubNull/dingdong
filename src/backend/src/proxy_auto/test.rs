use base64::Engine;
use http::{Method, Uri, Version};
use serde::{Deserialize, Serialize};

use super::compiled::{CompiledHttpRule, CompiledWsRule};
use super::config::{HttpMatchReplaceRule, MatchReplaceType, WsMatchReplaceRule};
use super::http::{apply_http_request_rules, apply_http_response_rules};
use super::ws::apply_ws_rules;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TestRuleKind {
    HttpRequest,
    HttpResponse,
    Ws,
}

#[derive(Debug, serde::Serialize, Deserialize)]
#[serde(untagged)]
pub enum TestRule {
    Http(HttpMatchReplaceRule),
    Ws(WsMatchReplaceRule),
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestRuleInput {
    pub kind: TestRuleKind,
    /// 规则 JSON 按 kind 反序列化：httpRequest/httpResponse → HttpMatchReplaceRule，
    /// ws → WsMatchReplaceRule。两者字段全可缺省，untagged 无法区分，必须经 kind 分派。
    pub rule: serde_json::Value,
    pub sample_base64: String,
    /// HTTP 试算用：当样本首行目标为 origin-form 时补全 scheme/authority。
    #[serde(default)]
    pub url: String,
    /// 试算 in-scope 门控。
    #[serde(default = "default_true")]
    pub in_scope: bool,
    /// WS 试算方向：true = 客户端到服务端。
    #[serde(default = "default_true")]
    pub client_to_server: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestRuleOutput {
    pub result_base64: String,
    pub changed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn run_test(input: TestRuleInput) -> TestRuleOutput {
    let sample = match base64::engine::general_purpose::STANDARD.decode(&input.sample_base64) {
        Ok(sample) => sample,
        Err(error) => {
            return TestRuleOutput::error(
                input.sample_base64,
                format!("样本 Base64 解码失败: {error}"),
            )
        }
    };
    let rule = parse_rule(input.kind, &input.rule);
    match (input.kind, rule) {
        (TestRuleKind::HttpRequest, Ok(TestRule::Http(rule))) => {
            test_http_request(rule, &sample, &input.url, input.in_scope)
        }
        (TestRuleKind::HttpResponse, Ok(TestRule::Http(rule))) => {
            test_http_response(rule, &sample, input.in_scope)
        }
        (TestRuleKind::Ws, Ok(TestRule::Ws(rule))) => test_ws(rule, sample, input.client_to_server),
        (_, Ok(rule)) => TestRuleOutput::error(
            input.sample_base64,
            format!(
                "规则类型与试算种类不匹配: kind={:?}, rule={}",
                input.kind,
                rule_kind(&rule)
            ),
        ),
        (_, Err(error)) => TestRuleOutput::error(input.sample_base64, error),
    }
}

fn parse_rule(kind: TestRuleKind, value: &serde_json::Value) -> Result<TestRule, String> {
    match kind {
        TestRuleKind::HttpRequest | TestRuleKind::HttpResponse => {
            serde_json::from_value::<HttpMatchReplaceRule>(value.clone())
                .map(TestRule::Http)
                .map_err(|error| format!("HTTP 规则无效: {error}"))
        }
        TestRuleKind::Ws => serde_json::from_value::<WsMatchReplaceRule>(value.clone())
            .map(TestRule::Ws)
            .map_err(|error| format!("WebSocket 规则无效: {error}")),
    }
}

fn rule_kind(rule: &TestRule) -> &'static str {
    match rule {
        TestRule::Http(_) => "http",
        TestRule::Ws(_) => "ws",
    }
}

impl TestRuleOutput {
    fn error(sample_base64: String, error: String) -> Self {
        Self {
            result_base64: sample_base64,
            changed: false,
            error: Some(error),
        }
    }
}

fn compile_http_single(rule: &HttpMatchReplaceRule) -> CompiledHttpRule {
    let regex = (rule.match_type == MatchReplaceType::Regex)
        .then(|| regex::Regex::new(&rule.match_expression))
        .and_then(Result::ok);
    CompiledHttpRule {
        rule: rule.clone(),
        regex,
    }
}

fn compile_ws_single(rule: &WsMatchReplaceRule) -> CompiledWsRule {
    let regex = (rule.match_type == MatchReplaceType::Regex)
        .then(|| regex::Regex::new(&rule.match_expression))
        .and_then(Result::ok);
    CompiledWsRule {
        rule: rule.clone(),
        regex,
    }
}

fn encode(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

fn test_http_request(
    rule: HttpMatchReplaceRule,
    sample: &[u8],
    url: &str,
    in_scope: bool,
) -> TestRuleOutput {
    let Some((mut parts, mut body)) = parse_raw_request(sample, url) else {
        return TestRuleOutput::error(
            encode(sample),
            "样本不是有效的 HTTP 请求报文（首行 + 头 + 空行）".to_string(),
        );
    };
    let compiled = compile_http_single(&rule);
    let changed = apply_http_request_rules(&[compiled], &mut parts, &mut body, in_scope, false);
    TestRuleOutput {
        result_base64: encode(&serialize_request(&parts, &body)),
        changed,
        error: None,
    }
}

fn test_http_response(rule: HttpMatchReplaceRule, sample: &[u8], in_scope: bool) -> TestRuleOutput {
    let Some((mut parts, mut body)) = parse_raw_response(sample) else {
        return TestRuleOutput::error(
            encode(sample),
            "样本不是有效的 HTTP 响应报文（状态行 + 头 + 空行）".to_string(),
        );
    };
    let compiled = compile_http_single(&rule);
    let changed = apply_http_response_rules(&[compiled], &mut parts, &mut body, in_scope, false);
    TestRuleOutput {
        result_base64: encode(&serialize_response(&parts, &body)),
        changed,
        error: None,
    }
}

fn test_ws(
    rule: WsMatchReplaceRule,
    mut sample: Vec<u8>,
    client_to_server: bool,
) -> TestRuleOutput {
    let compiled = compile_ws_single(&rule);
    let changed = apply_ws_rules(&[compiled], client_to_server, &mut sample, true, false);
    TestRuleOutput {
        result_base64: encode(&sample),
        changed,
        error: None,
    }
}

struct RawHead {
    first_line: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

fn split_head(sample: &[u8]) -> Option<RawHead> {
    let (head, body) = split_head_body(sample);
    let text = String::from_utf8_lossy(head);
    let mut lines = text.split("\r\n");
    let first_line = lines.next()?.trim().to_string();
    if first_line.is_empty() {
        return None;
    }
    let mut headers = Vec::new();
    for line in lines {
        let line = line.trim_end();
        if line.is_empty() {
            continue;
        }
        let Some((name, value)) = line.split_once(':') else {
            continue;
        };
        headers.push((name.trim().to_string(), value.trim().to_string()));
    }
    Some(RawHead {
        first_line,
        headers,
        body: body.to_vec(),
    })
}

fn split_head_body(sample: &[u8]) -> (&[u8], &[u8]) {
    if let Some(index) = find_subslice(sample, b"\r\n\r\n") {
        return (&sample[..index], &sample[index + 4..]);
    }
    if let Some(index) = find_subslice(sample, b"\n\n") {
        return (&sample[..index], &sample[index + 2..]);
    }
    (sample, &[])
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

fn parse_raw_request(sample: &[u8], url: &str) -> Option<(http::request::Parts, Vec<u8>)> {
    let head = split_head(sample)?;
    let mut segments = head.first_line.split_whitespace();
    let method = segments.next()?;
    let target = segments.next()?;
    let method = Method::from_bytes(method.as_bytes()).ok()?;
    let uri = build_test_uri(target, url)?;
    let mut builder = http::Request::builder().method(method).uri(uri);
    for (name, value) in &head.headers {
        builder = builder.header(name, value);
    }
    let request = builder.body(()).ok()?;
    let (parts, _) = request.into_parts();
    Some((parts, head.body))
}

fn build_test_uri(target: &str, url: &str) -> Option<Uri> {
    if target.starts_with("http://") || target.starts_with("https://") {
        return target.parse().ok();
    }
    // URL 可缺省：origin-form 目标且未给 URL 时按相对 URI 解析（host 仅用于展示，门控由 inScope 承担）。
    let base: Option<Uri> = if url.trim().is_empty() {
        None
    } else {
        url.parse().ok()
    };
    let mut builder = Uri::builder();
    if let Some(base) = &base {
        if let Some(scheme) = base.scheme_str() {
            builder = builder.scheme(scheme);
        }
        if let Some(authority) = base.authority() {
            builder = builder.authority(authority.as_str());
        }
    }
    let path_and_query = if target.is_empty() { "/" } else { target };
    builder.path_and_query(path_and_query).build().ok()
}

fn parse_raw_response(sample: &[u8]) -> Option<(http::response::Parts, Vec<u8>)> {
    let head = split_head(sample)?;
    let status = head
        .first_line
        .split_whitespace()
        .nth(1)?
        .parse::<u16>()
        .ok()?;
    let status = http::StatusCode::from_u16(status).ok()?;
    let mut builder = http::Response::builder().status(status);
    for (name, value) in &head.headers {
        builder = builder.header(name, value);
    }
    let response = builder.body(()).ok()?;
    let (parts, _) = response.into_parts();
    Some((parts, head.body))
}

fn serialize_request(parts: &http::request::Parts, body: &[u8]) -> Vec<u8> {
    let target = parts
        .uri
        .path_and_query()
        .map(|value| value.as_str().to_string())
        .unwrap_or_else(|| "/".to_string());
    let version = if parts.version == Version::HTTP_2 {
        "HTTP/2"
    } else {
        "HTTP/1.1"
    };
    let mut out = format!("{} {} {}\r\n", parts.method, target, version).into_bytes();
    append_headers(&mut out, &parts.headers);
    out.extend_from_slice(b"\r\n");
    out.extend_from_slice(body);
    out
}

fn serialize_response(parts: &http::response::Parts, body: &[u8]) -> Vec<u8> {
    let reason = parts.status.canonical_reason().unwrap_or("");
    let mut out = format!("HTTP/1.1 {} {}\r\n", parts.status.as_u16(), reason).into_bytes();
    append_headers(&mut out, &parts.headers);
    out.extend_from_slice(b"\r\n");
    out.extend_from_slice(body);
    out
}

fn append_headers(out: &mut Vec<u8>, headers: &http::HeaderMap) {
    for (name, value) in headers {
        let value = value.to_str().unwrap_or_default();
        out.extend_from_slice(format!("{name}: {value}\r\n").as_bytes());
    }
}

#[cfg(test)]
#[path = "test_api_tests.rs"]
mod tests;
