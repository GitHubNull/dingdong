//! API 提取引擎：对标 repeaterManger ApiExtractionEngine。
//! enabled 且 valid 的规则按 priority 升序 first-match-wins；全部未命中返回 URL 路径。

use super::api_rule::{ApiRule, ApiRuleMethod, ApiRuleSource};

/// body 参与提取的大小上限（1 MiB，对标参考 MAX_BODY_SIZE_FOR_EXTRACTION）。
const MAX_BODY_SIZE_FOR_EXTRACTION: usize = 1024 * 1024;

/// 提取输入（请求拆解后的文本部件；path/query/headers 为自有字符串）。
pub struct ExtractInput<'a> {
    pub path: String,
    pub query: String,
    /// 请求头行列表（"Name: value"）
    pub headers: Vec<String>,
    pub body: &'a [u8],
    pub content_type: Option<&'a str>,
}

impl<'a> ExtractInput<'a> {
    /// 从完整 URL 与部件构造（path/query 自动拆分）。
    pub fn from_url_parts(
        url: &str,
        headers_text: &str,
        body: &'a [u8],
        content_type: Option<&'a str>,
    ) -> Self {
        let (path, query) = split_url(url);
        Self {
            path,
            query,
            headers: headers_text
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .map(str::to_string)
                .collect(),
            body,
            content_type,
        }
    }
}

/// 拆分 URL 为 (path, query)。
fn split_url(url: &str) -> (String, String) {
    if let Ok(parsed) = url::Url::parse(url) {
        return (
            parsed.path().to_string(),
            parsed.query().unwrap_or_default().to_string(),
        );
    }
    let (before_fragment, _) = url.split_once('#').unwrap_or((url, ""));
    match before_fragment.split_once('?') {
        Some((head, query)) => {
            let path = head
                .split_once("://")
                .and_then(|(_, rest)| rest.split_once('/'))
                .map(|(_, tail)| format!("/{tail}"))
                .unwrap_or_else(|| head.to_string());
            (path, query.to_string())
        }
        None => (before_fragment.to_string(), String::new()),
    }
}

/// 提取 API 标识：first-match-wins；无规则或未命中返回 path（为空时 "/"）。
pub fn extract_api(input: &ExtractInput, rules: &[ApiRule]) -> String {
    let mut active: Vec<&ApiRule> = rules
        .iter()
        .filter(|rule| rule.enabled && rule.is_valid())
        .collect();
    active.sort_by_key(|rule| rule.priority);
    for rule in active {
        if let Some(result) = apply_rule(rule, input) {
            let trimmed = result.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    if input.path.is_empty() {
        "/".to_string()
    } else {
        input.path.clone()
    }
}

/// 单规则应用；不匹配返回 None。
pub fn apply_rule(rule: &ApiRule, input: &ExtractInput) -> Option<String> {
    match rule.source_enum() {
        ApiRuleSource::UrlPath => apply_text_rule(rule, &input.path),
        ApiRuleSource::UrlQuery => apply_text_rule(rule, &input.query),
        ApiRuleSource::Header => apply_header_rule(rule, &input.headers),
        ApiRuleSource::Body => apply_body_rule(rule, input),
    }
}

fn apply_text_rule(rule: &ApiRule, text: &str) -> Option<String> {
    match rule.method_enum() {
        ApiRuleMethod::Regex => regex_extract(rule.expression.trim(), text),
        ApiRuleMethod::Substr => substr_extract(rule.expression.trim(), text),
        _ => None,
    }
}

fn apply_header_rule(rule: &ApiRule, headers: &[String]) -> Option<String> {
    let expression = rule.expression.trim();
    match rule.method_enum() {
        ApiRuleMethod::Regex => {
            let compiled = regex::Regex::new(expression).ok()?;
            for line in headers {
                if let Some(captures) = compiled.captures(line) {
                    return captures
                        .get(1)
                        .or_else(|| captures.get(0))
                        .map(|group| group.as_str().to_string());
                }
            }
            None
        }
        ApiRuleMethod::Substr => {
            // 三段式 "Header-Name,START,END"：先按名字匹配 header 再截取 value
            let parts: Vec<&str> = expression.splitn(3, ',').collect();
            let three_segment = parts.len() == 3
                && !parts[0].trim().is_empty()
                && parts[1].trim().parse::<i64>().is_ok()
                && (parts[2].trim().eq_ignore_ascii_case("END")
                    || parts[2].trim().parse::<i64>().is_ok());
            if three_segment {
                let name = parts[0].trim().to_ascii_lowercase();
                let spec = format!("{},{}", parts[1].trim(), parts[2].trim());
                for line in headers {
                    if let Some((header_name, value)) = line.split_once(':') {
                        if header_name.trim().eq_ignore_ascii_case(&name) {
                            return substr_extract(&spec, value.trim());
                        }
                    }
                }
                return None;
            }
            substr_extract(
                expression,
                headers.first().map(String::as_str).unwrap_or(""),
            )
        }
        _ => None,
    }
}

fn apply_body_rule(rule: &ApiRule, input: &ExtractInput) -> Option<String> {
    if input.body.is_empty() || input.body.len() > MAX_BODY_SIZE_FOR_EXTRACTION {
        return None;
    }
    if !is_text_body(input.content_type, input.body) {
        return None;
    }
    let text = std::str::from_utf8(input.body).ok()?;
    match rule.method_enum() {
        ApiRuleMethod::Regex => regex_extract(rule.expression.trim(), text),
        ApiRuleMethod::Substr => substr_extract(rule.expression.trim(), text),
        ApiRuleMethod::JsonPath => {
            crate::session::json_path::get_value(text, normalize_json_path(rule.expression.trim()))
        }
        ApiRuleMethod::XPath => crate::session::xml_read::get_value(text, rule.expression.trim()),
    }
}

/// JSONPath 规范化：剥掉 `$` / `$.` 前缀（session 简化路径不含根符）。
fn normalize_json_path(expression: &str) -> &str {
    let stripped = expression.strip_prefix("$.").unwrap_or(expression);
    stripped.strip_prefix('$').unwrap_or(stripped)
}

/// 正则提取：有捕获组取 group(1)，否则 group(0)。
fn regex_extract(expression: &str, text: &str) -> Option<String> {
    let compiled = regex::Regex::new(expression).ok()?;
    let captures = compiled.captures(text)?;
    captures
        .get(1)
        .or_else(|| captures.get(0))
        .map(|group| group.as_str().to_string())
}

/// 子串截取："START,END"；END 为正整数（不含）、负整数（从末尾倒数）或 END（到末尾）。
fn substr_extract(expression: &str, text: &str) -> Option<String> {
    let (start_text, end_text) = expression.split_once(',')?;
    let start: usize = start_text.trim().parse().ok()?;
    let chars: Vec<char> = text.chars().collect();
    if start >= chars.len() {
        return None;
    }
    let end_text = end_text.trim();
    let end = if end_text.eq_ignore_ascii_case("END") {
        chars.len()
    } else {
        let value: i64 = end_text.parse().ok()?;
        if value < 0 {
            chars.len().saturating_sub((-value) as usize)
        } else {
            (value as usize).min(chars.len())
        }
    };
    if end <= start {
        return None;
    }
    Some(chars[start..end].iter().collect())
}

/// 文本 body 判定：Content-Type 白名单/黑名单 + 前 512 字节 null 启发式。
fn is_text_body(content_type: Option<&str>, body: &[u8]) -> bool {
    if let Some(value) = content_type {
        let lower = value.to_ascii_lowercase();
        if lower.starts_with("multipart/")
            || lower.contains("octet-stream")
            || lower.starts_with("image/")
            || lower.starts_with("video/")
            || lower.starts_with("audio/")
        {
            return false;
        }
        if lower.contains("json")
            || lower.contains("xml")
            || lower.starts_with("text/")
            || lower.contains("x-www-form-urlencoded")
        {
            return true;
        }
        if lower.starts_with("application/") {
            return !body.iter().take(512).any(|byte| *byte == 0);
        }
        return false;
    }
    !body.iter().take(512).any(|byte| *byte == 0)
}

#[cfg(test)]
#[path = "api_extract_tests.rs"]
mod api_extract_tests;
