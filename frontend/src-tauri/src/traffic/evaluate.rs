use std::collections::HashMap;

use regex::Regex;

use crate::utils::http_decode::{decode_body, header_value};

use super::config::CaptureFilter;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CaptureFilterSnapshot {
    pub filter: CaptureFilter,
    pub source: String,
    pub request_content_type: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CaptureDecision {
    Discard,
    IncludeNow,
    Pending(Box<CaptureFilterSnapshot>),
}

pub struct RequestFacts<'a> {
    pub source: &'a str,
    pub method: &'a str,
    pub host: &'a str,
    pub path: &'a str,
    pub extension: Option<&'a str>,
    pub has_params: bool,
    pub has_body_params: bool,
    pub content_type: Option<&'a str>,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
}

pub struct ResponseFacts<'a> {
    pub status_code: i64,
    pub content_type: Option<&'a str>,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NumericRange {
    pub min: u16,
    pub max: u16,
}

pub fn parse_status_ranges(expression: &str) -> Result<Vec<NumericRange>, String> {
    let mut ranges = Vec::new();
    if expression.trim().is_empty() {
        return Ok(ranges);
    }
    for raw_part in expression.split(',') {
        let part = raw_part.trim();
        let invalid = || format!("状态码表达式无效: {expression}");
        let (min, max) = match part.split_once('-') {
            Some((left, right)) => {
                let min = left.trim().parse::<u16>().map_err(|_| invalid())?;
                let max = right.trim().parse::<u16>().map_err(|_| invalid())?;
                (min, max)
            }
            None => {
                let value = part.parse::<u16>().map_err(|_| invalid())?;
                (value, value)
            }
        };
        if !(100..=599).contains(&min) || !(100..=599).contains(&max) || min > max {
            return Err(invalid());
        }
        ranges.push(NumericRange { min, max });
    }
    Ok(ranges)
}

pub fn request_matches(filter: &CaptureFilter, request: &RequestFacts<'_>) -> bool {
    source_matches(&filter.source, &filter.plugin_name, request.source)
        && methods_match(&filter.methods, request.method)
        && host_matches(&filter.host_include, &filter.host_exclude, request.host)
        && path_matches(&filter.path_include, &filter.path_exclude, request.path)
        && extensions_match(&filter.extensions, request.extension)
        && (!filter.only_with_params || request.has_params || request.has_body_params)
        && body_contains(request.headers, request.body, &filter.request_body_contains)
}

pub fn response_matches(snapshot: &CaptureFilterSnapshot, response: &ResponseFacts<'_>) -> bool {
    let filter = &snapshot.filter;
    if !status_matches(&filter.status_expression, response.status_code) {
        return false;
    }
    let content_type = response
        .content_type
        .or(snapshot.request_content_type.as_deref());
    mime_matches(&filter.mime_include, content_type)
        && body_contains(
            response.headers,
            response.body,
            &filter.response_body_contains,
        )
}

fn source_matches(configured: &str, plugin_name: &str, actual: &str) -> bool {
    if configured.is_empty() {
        return true;
    }
    if configured == "plugin" {
        let Some(name) = actual.strip_prefix("plugin:") else {
            return false;
        };
        let wanted = plugin_name.trim();
        return wanted.is_empty() || wanted.eq_ignore_ascii_case(name);
    }
    configured == actual
}

fn methods_match(configured: &[String], method: &str) -> bool {
    if configured.is_empty() {
        return true;
    }
    configured
        .iter()
        .any(|value| value.trim().eq_ignore_ascii_case(method))
}

fn host_matches(include: &str, exclude: &str, host: &str) -> bool {
    let include = include.trim().to_lowercase();
    let exclude = exclude.trim().to_lowercase();
    let host = host.to_lowercase();
    if !exclude.is_empty() && host.contains(&exclude) {
        return false;
    }
    include.is_empty() || host.contains(&include)
}

fn path_matches(include: &str, exclude: &str, path: &str) -> bool {
    if matches_regex(exclude, path) {
        return false;
    }
    include.trim().is_empty() || matches_regex(include, path)
}

fn matches_regex(pattern: &str, value: &str) -> bool {
    if pattern.trim().is_empty() {
        return false;
    }
    Regex::new(pattern)
        .map(|regex| regex.is_match(value))
        .unwrap_or(false)
}

fn extensions_match(configured: &[String], extension: Option<&str>) -> bool {
    let entries: Vec<String> = configured
        .iter()
        .map(|value| normalize_extension(value))
        .filter(|value| !value.is_empty())
        .collect();
    if entries.is_empty() {
        return true;
    }
    let actual = match extension {
        Some(value) if !value.trim().is_empty() => normalize_extension(value),
        _ => "(none)".to_string(),
    };
    entries.iter().any(|entry| entry == &actual)
}

fn normalize_extension(value: &str) -> String {
    let trimmed = value.trim().to_lowercase();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed == "(none)" {
        return "(none)".to_string();
    }
    let stripped = trimmed.trim_start_matches('.');
    if stripped.is_empty() {
        String::new()
    } else {
        stripped.to_string()
    }
}

fn status_matches(expression: &str, status_code: i64) -> bool {
    let ranges = match parse_status_ranges(expression) {
        Ok(ranges) => ranges,
        Err(_) => return false,
    };
    if ranges.is_empty() {
        return true;
    }
    let status = status_code.clamp(0, i64::from(u16::MAX)) as u16;
    ranges
        .iter()
        .any(|range| status >= range.min && status <= range.max)
}

fn mime_matches(configured: &str, content_type: Option<&str>) -> bool {
    if configured.trim().is_empty() {
        return true;
    }
    let Some(content_type) = content_type else {
        return false;
    };
    let actual = content_type
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_lowercase();
    configured.split(',').any(|token| {
        let token = token.trim().to_lowercase();
        !token.is_empty() && actual.contains(&token)
    })
}

fn body_contains(headers: &HashMap<String, String>, body: &[u8], needle: &str) -> bool {
    if needle.trim().is_empty() {
        return true;
    }
    let encoding = header_value(headers, "content-encoding");
    let decoded = decode_body(body, &encoding);
    let haystack = String::from_utf8_lossy(&decoded).to_lowercase();
    haystack.contains(&needle.to_lowercase())
}
