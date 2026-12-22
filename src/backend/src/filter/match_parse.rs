use regex::RegexBuilder;

use super::match_rule::{issue, MatchExpr, MatchLocation, MatchRule, MatchValidationIssue};

pub(super) fn parse_simple(text: &str) -> (Vec<MatchRule>, Vec<MatchValidationIssue>) {
    let mut rules = Vec::new();
    let mut errors = Vec::new();
    for (index, raw_line) in text.lines().enumerate() {
        let line_number = u32::try_from(index + 1).unwrap_or(u32::MAX);
        let line = strip_comment(raw_line).trim();
        if line.is_empty() {
            continue;
        }
        match parse_simple_line(line) {
            Ok(rule) => rules.push(rule),
            Err(message) => errors.push(issue(Some(line_number), message)),
        }
    }
    (rules, errors)
}

fn parse_simple_line(line: &str) -> Result<MatchRule, String> {
    if !line.contains(',') {
        return Ok(MatchRule {
            protocol: None,
            host: None,
            port: None,
            location: MatchLocation::Path,
            expr: MatchExpr::Keyword {
                value: line.to_string(),
                ignore_case: false,
                full: false,
            },
        });
    }
    let columns: Vec<&str> = line.split(',').map(str::trim).collect();
    if columns.len() != 6 {
        return Err(format!(
            "expected 6 comma-separated columns (protocol, host, port, location, type, expression), got {}",
            columns.len()
        ));
    }
    Ok(MatchRule {
        protocol: parse_protocol_text(columns[0])?,
        host: parse_host_text(columns[1])?,
        port: parse_port_opt(columns[2])?,
        location: parse_location(columns[3])?,
        expr: parse_simple_expr(columns[4], columns[5])?,
    })
}

pub(super) fn strip_comment(line: &str) -> &str {
    let mut previous_whitespace = true;
    for (index, character) in line.char_indices() {
        if character == '#' && previous_whitespace {
            return &line[..index];
        }
        previous_whitespace = character.is_whitespace();
    }
    line
}

pub(super) fn parse_protocol_text(text: &str) -> Result<Option<bool>, String> {
    let value = text.trim();
    if value.is_empty() || value == "*" {
        return Ok(None);
    }
    if value.eq_ignore_ascii_case("http") {
        return Ok(Some(false));
    }
    if value.eq_ignore_ascii_case("https") {
        return Ok(Some(true));
    }
    Err(format!(
        "invalid protocol '{value}' (expected http, https, or *)"
    ))
}

pub(super) fn parse_host_text(text: &str) -> Result<Option<String>, String> {
    let value = text.trim();
    if value.is_empty() || value == "*" {
        return Ok(None);
    }
    if value.contains('/') || value.chars().any(char::is_whitespace) {
        return Err(format!("invalid host '{value}'"));
    }
    Ok(Some(value.to_lowercase()))
}

fn parse_port_opt(text: &str) -> Result<Option<u16>, String> {
    let value = text.trim();
    if value.is_empty() || value == "*" {
        return Ok(None);
    }
    parse_port_text(value).map(Some)
}

pub(super) fn parse_port_text(text: &str) -> Result<u16, String> {
    let port: u32 = text.parse().map_err(|_| format!("invalid port '{text}'"))?;
    if !(1..=65535).contains(&port) {
        return Err(format!("port {port} is out of range 1-65535"));
    }
    Ok(port as u16)
}

pub(super) fn parse_location(text: &str) -> Result<MatchLocation, String> {
    let value = text.trim();
    if value.is_empty() || value == "*" {
        return Ok(MatchLocation::Any);
    }
    let (kind, selector) = match value.split_once(':') {
        Some((kind, selector)) => (kind.trim().to_ascii_lowercase(), Some(selector.trim())),
        None => (value.to_ascii_lowercase(), None),
    };
    if selector.is_some_and(str::is_empty) {
        return Err(format!("location '{value}' has an empty selector"));
    }
    match kind.as_str() {
        "path" => no_selector(value, selector, MatchLocation::Path),
        "body" => no_selector(value, selector, MatchLocation::Body),
        "query" => Ok(selector
            .map(|key| MatchLocation::QueryKey(key.to_string()))
            .unwrap_or(MatchLocation::Query)),
        "header" => Ok(selector
            .map(|name| MatchLocation::HeaderName(name.to_ascii_lowercase()))
            .unwrap_or(MatchLocation::Header)),
        "json" => Ok(selector
            .map(|path| MatchLocation::JsonPath(path.to_string()))
            .unwrap_or(MatchLocation::Json)),
        "xml" => Ok(selector
            .map(|path| MatchLocation::XmlPath(path.to_string()))
            .unwrap_or(MatchLocation::Xml)),
        "form" => Ok(selector
            .map(|key| MatchLocation::FormKey(key.to_string()))
            .unwrap_or(MatchLocation::Form)),
        other => Err(format!(
            "unknown location type '{other}' (expected path, query, header, json, xml, form, body, or *)"
        )),
    }
}

fn no_selector(
    value: &str,
    selector: Option<&str>,
    location: MatchLocation,
) -> Result<MatchLocation, String> {
    if selector.is_some() {
        Err(format!("location '{value}' does not accept a selector"))
    } else {
        Ok(location)
    }
}

fn parse_simple_expr(spec: &str, value: &str) -> Result<MatchExpr, String> {
    let spec = spec.trim();
    if spec.is_empty() {
        return Err("expression type is required (keyword or regex)".to_string());
    }
    let value = value.trim();
    if value.is_empty() {
        return Err("expression is required".to_string());
    }
    let mut mode: Option<&str> = None;
    let mut ignore_case = false;
    let mut full = false;
    for raw_token in spec.split('/') {
        let token = raw_token.trim();
        let lower = token.to_ascii_lowercase();
        match lower.as_str() {
            "keyword" | "regex" => {
                if mode.is_none() {
                    mode = Some(if lower == "keyword" {
                        "keyword"
                    } else {
                        "regex"
                    });
                }
            }
            "i" => ignore_case = true,
            "full" => full = true,
            "" => return Err("expression type contains an empty modifier".to_string()),
            other => return Err(format!("unknown expression modifier '{other}'")),
        }
    }
    let mode = mode.ok_or_else(|| "expression type must include keyword or regex".to_string())?;
    if mode == "keyword" {
        return Ok(MatchExpr::Keyword {
            value: value.to_string(),
            ignore_case,
            full,
        });
    }
    if full {
        return Err("modifier 'full' is only supported for keyword".to_string());
    }
    let regex = RegexBuilder::new(value)
        .case_insensitive(ignore_case)
        .build()
        .map_err(|error| format!("invalid regular expression: {error}"))?;
    Ok(MatchExpr::Regex {
        regex,
        pattern: value.to_string(),
        ignore_case,
    })
}
