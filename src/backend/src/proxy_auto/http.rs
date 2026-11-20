use http::header::HeaderValue;
use http::{Method, Uri, Version};

use super::compiled::CompiledHttpRule;
use super::config::{HttpRuleItem, MatchReplaceType};
use super::http_header::apply_header_rule;

/// body 类规则参与匹配的最大字节数（防用户正则灾难性回溯拖垮代理）。
pub const MAX_BODY_RULE_BYTES: usize = 1024 * 1024;

pub fn apply_http_request_rules(
    rules: &[CompiledHttpRule],
    parts: &mut http::request::Parts,
    body: &mut Vec<u8>,
    in_scope: bool,
    only_in_scope: bool,
) -> bool {
    if rules.is_empty() || (only_in_scope && !in_scope) {
        return false;
    }
    let mut changed = false;
    for rule in rules {
        if !rule.rule.item.is_request_phase() {
            continue;
        }
        match rule.rule.item {
            HttpRuleItem::RequestHeader => {
                changed |= apply_header_rule(rule, &mut parts.headers);
            }
            HttpRuleItem::RequestBody => {
                changed |= apply_body_rule(rule, body);
            }
            HttpRuleItem::RequestParamName => {
                changed |= apply_param_rule(rule, parts, body, true);
            }
            HttpRuleItem::RequestParamValue => {
                changed |= apply_param_rule(rule, parts, body, false);
            }
            HttpRuleItem::RequestFirstLine => {
                changed |= apply_first_line_rule(rule, parts);
            }
            _ => {}
        }
    }
    changed
}

pub fn apply_http_response_rules(
    rules: &[CompiledHttpRule],
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
    in_scope: bool,
    only_in_scope: bool,
) -> bool {
    if rules.is_empty() || (only_in_scope && !in_scope) {
        return false;
    }
    let mut changed = false;
    for rule in rules {
        match rule.rule.item {
            HttpRuleItem::ResponseHeader => {
                changed |= apply_header_rule(rule, &mut parts.headers);
            }
            HttpRuleItem::ResponseBody => {
                changed |= apply_body_rule(rule, body);
            }
            _ => {}
        }
    }
    changed
}

fn apply_body_rule(rule: &CompiledHttpRule, body: &mut Vec<u8>) -> bool {
    if body.is_empty() || body.len() > MAX_BODY_RULE_BYTES {
        return false;
    }
    let Ok(text) = std::str::from_utf8(body) else {
        return false;
    };
    let replaced = replace_text(
        rule,
        text,
        rule.regex.as_ref(),
        &rule.rule.match_expression,
        &rule.rule.replace_expression,
    );
    if replaced == text {
        return false;
    }
    *body = replaced.into_owned().into_bytes();
    true
}

fn replace_text<'a>(
    rule: &CompiledHttpRule,
    text: &'a str,
    regex: Option<&regex::Regex>,
    expression: &str,
    replacement: &str,
) -> std::borrow::Cow<'a, str> {
    match rule.rule.match_type {
        MatchReplaceType::Literal => std::borrow::Cow::Owned(text.replace(expression, replacement)),
        MatchReplaceType::Regex => match regex {
            Some(regex) => regex.replace_all(text, replacement),
            None => std::borrow::Cow::Borrowed(text),
        },
    }
}

/// 参数名/值规则：作用于 URL query 与 urlencoded 请求体。
fn apply_param_rule(
    rule: &CompiledHttpRule,
    parts: &mut http::request::Parts,
    body: &mut Vec<u8>,
    name_mode: bool,
) -> bool {
    let mut changed = false;
    if let Some(query) = parts.uri.query().map(str::to_string) {
        if let Some(new_query) = transform_params(rule, &query, name_mode) {
            if rebuild_uri(parts, Some(&new_query)) {
                changed = true;
            }
        }
    }
    let content_type = parts
        .headers
        .get(http::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();
    if content_type
        .split(';')
        .next()
        .map(|mime| {
            mime.trim()
                .eq_ignore_ascii_case("application/x-www-form-urlencoded")
        })
        .unwrap_or(false)
        && body.len() <= MAX_BODY_RULE_BYTES
        && std::str::from_utf8(body).is_ok()
    {
        let text = String::from_utf8_lossy(body).into_owned();
        if let Some(new_body) = transform_params(rule, &text, name_mode) {
            *body = new_body.into_bytes();
            changed = true;
        }
    }
    changed
}

fn transform_params(rule: &CompiledHttpRule, params: &str, name_mode: bool) -> Option<String> {
    if params.is_empty() {
        return None;
    }
    let expression = rule.rule.match_expression.as_str();
    let mut changed = false;
    let transformed: Vec<String> = params
        .split('&')
        .map(|pair| {
            let (name, value) = match pair.split_once('=') {
                Some((name, value)) => (name, Some(value)),
                None => (pair, None),
            };
            let target = if name_mode { name } else { value.unwrap_or("") };
            let replaced = replace_text(
                rule,
                target,
                rule.regex.as_ref(),
                expression,
                &rule.rule.replace_expression,
            );
            if replaced != target {
                changed = true;
            }
            let replaced = replaced.into_owned();
            match (name_mode, value) {
                (true, Some(value)) => format!("{replaced}={value}"),
                (true, None) => replaced,
                (false, Some(_)) => format!("{name}={replaced}"),
                (false, None) => name.to_string(),
            }
        })
        .collect();
    changed.then(|| transformed.join("&"))
}

fn rebuild_uri(parts: &mut http::request::Parts, new_query: Option<&str>) -> bool {
    let path = parts.uri.path().to_string();
    let path_and_query = match new_query {
        Some(query) if !query.is_empty() => format!("{path}?{query}"),
        _ => path,
    };
    let mut builder = Uri::builder();
    if let Some(scheme) = parts.uri.scheme_str() {
        builder = builder.scheme(scheme);
    }
    if let Some(authority) = parts.uri.authority() {
        builder = builder.authority(authority.as_str());
    }
    match builder.path_and_query(path_and_query).build() {
        Ok(uri) => {
            parts.uri = uri;
            true
        }
        Err(_) => false,
    }
}

/// 首行规则：HTTP/1 形如「METHOD 目标 HTTP/版本」，HTTP/2 用「METHOD 目标」近似。
/// 改写后无法解析回方法/目标时跳过该条规则。
fn apply_first_line_rule(rule: &CompiledHttpRule, parts: &mut http::request::Parts) -> bool {
    let target = parts
        .uri
        .path_and_query()
        .map(|value| value.as_str().to_string())
        .unwrap_or_else(|| "/".to_string());
    let line = if parts.version == Version::HTTP_2 {
        format!("{} {}", parts.method, target)
    } else {
        format!(
            "{} {} {}",
            parts.method,
            target,
            version_text(parts.version)
        )
    };
    let replaced = replace_text(
        rule,
        &line,
        rule.regex.as_ref(),
        &rule.rule.match_expression,
        &rule.rule.replace_expression,
    );
    if replaced == line {
        return false;
    }
    let segments: Vec<&str> = replaced.split_whitespace().collect();
    let (method_str, target_str) = match (parts.version, segments.as_slice()) {
        (Version::HTTP_2, [method, target]) => (*method, *target),
        (_, [method, target, _version]) => (*method, *target),
        _ => return false,
    };
    let Ok(method) = Method::from_bytes(method_str.as_bytes()) else {
        return false;
    };
    let uri: Uri = if target_str.starts_with("http://") || target_str.starts_with("https://") {
        let Ok(uri) = target_str.parse() else {
            return false;
        };
        uri
    } else {
        if !target_str.starts_with('/') {
            return false;
        }
        let mut builder = Uri::builder();
        if let Some(scheme) = parts.uri.scheme_str() {
            builder = builder.scheme(scheme);
        }
        if let Some(authority) = parts.uri.authority() {
            builder = builder.authority(authority.as_str());
        }
        let Ok(uri) = builder.path_and_query(target_str).build() else {
            return false;
        };
        uri
    };
    let old_authority = parts.uri.authority().map(|value| value.to_string());
    parts.method = method;
    parts.uri = uri;
    if let (Some(old), Some(new)) = (
        old_authority,
        parts.uri.authority().map(|value| value.to_string()),
    ) {
        if old != new {
            if let Ok(value) = HeaderValue::from_str(&new) {
                parts.headers.insert(http::header::HOST, value);
            }
        }
    }
    true
}

fn version_text(version: Version) -> &'static str {
    match version {
        Version::HTTP_09 => "HTTP/0.9",
        Version::HTTP_10 => "HTTP/1.0",
        Version::HTTP_11 => "HTTP/1.1",
        Version::HTTP_2 => "HTTP/2",
        Version::HTTP_3 => "HTTP/3",
        _ => "HTTP/1.1",
    }
}

#[cfg(test)]
#[path = "http_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "http_param_tests.rs"]
mod param_tests;
