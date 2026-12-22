use regex::RegexBuilder;
use serde::Deserialize;

use super::match_parse::{
    parse_host_text, parse_location, parse_port_text, parse_protocol_text, strip_comment,
};
use super::match_rule::{issue, MatchExpr, MatchLocation, MatchRule, MatchValidationIssue};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct YamlRulesDoc {
    #[serde(default)]
    rules: Option<Vec<YamlRule>>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct YamlRule {
    #[serde(default)]
    protocol: Option<serde_yaml::Value>,
    #[serde(default)]
    host: Option<serde_yaml::Value>,
    #[serde(default)]
    port: Option<serde_yaml::Value>,
    #[serde(default)]
    location: Option<serde_yaml::Value>,
    #[serde(rename = "type", default)]
    kind: Option<serde_yaml::Value>,
    #[serde(default)]
    value: Option<serde_yaml::Value>,
    #[serde(default)]
    ignore_case: Option<bool>,
    #[serde(default)]
    full_match: Option<bool>,
}

pub(super) fn parse_yaml(text: &str) -> (Vec<MatchRule>, Vec<MatchValidationIssue>) {
    if text
        .lines()
        .all(|line| strip_comment(line).trim().is_empty())
    {
        return (Vec::new(), Vec::new());
    }
    let document: YamlRulesDoc = match serde_yaml::from_str(text) {
        Ok(document) => document,
        Err(error) => {
            let error_line = error
                .location()
                .and_then(|location| u32::try_from(location.line()).ok().filter(|line| *line > 0));
            let message = format!("invalid YAML: {error}");
            return (Vec::new(), vec![issue(error_line, message)]);
        }
    };
    let rule_lines = yaml_rule_lines(text);
    let mut rules = Vec::new();
    let mut errors = Vec::new();
    for (index, raw_rule) in document.rules.unwrap_or_default().into_iter().enumerate() {
        let line = rule_lines.get(index).copied();
        match parse_yaml_rule(raw_rule) {
            Ok(rule) => rules.push(rule),
            Err(message) => errors.push(issue(line, format!("rules[{}]: {message}", index + 1))),
        }
    }
    (rules, errors)
}

fn yaml_rule_lines(text: &str) -> Vec<u32> {
    text.lines()
        .enumerate()
        .filter_map(|(index, line)| {
            let trimmed = line.trim_start();
            (trimmed.starts_with("- ") || trimmed == "-")
                .then(|| u32::try_from(index + 1).ok())
                .flatten()
        })
        .collect()
}

fn parse_yaml_rule(rule: YamlRule) -> Result<MatchRule, String> {
    let protocol = parse_yaml_value_string(rule.protocol, "protocol")?
        .map(|value| parse_protocol_text(&value))
        .transpose()?
        .flatten();
    let host = parse_yaml_value_string(rule.host, "host")?
        .map(|value| parse_host_text(&value))
        .transpose()?
        .flatten();
    let port = parse_yaml_port(rule.port)?;
    let location = parse_yaml_value_string(rule.location, "location")?
        .map(|value| parse_location(&value))
        .transpose()?
        .unwrap_or(MatchLocation::Any);
    let kind = parse_yaml_value_string(rule.kind, "type")?
        .unwrap_or_else(|| "keyword".to_string())
        .trim()
        .to_ascii_lowercase();
    let value = parse_yaml_value_string(rule.value, "value")?
        .ok_or_else(|| "value is required".to_string())?;
    if value.trim().is_empty() {
        return Err("value is required and cannot be empty".to_string());
    }
    let ignore_case = rule.ignore_case.unwrap_or(false);
    let full_match = rule.full_match.unwrap_or(false);
    let expr = match kind.as_str() {
        "" | "keyword" => MatchExpr::Keyword {
            value,
            ignore_case,
            full: full_match,
        },
        "regex" => {
            if ignore_case {
                return Err("ignoreCase is only supported for keyword".to_string());
            }
            if full_match {
                return Err("fullMatch is only supported for keyword".to_string());
            }
            let regex = RegexBuilder::new(&value)
                .build()
                .map_err(|error| format!("invalid regular expression: {error}"))?;
            MatchExpr::Regex {
                regex,
                pattern: value,
                ignore_case: false,
            }
        }
        other => {
            return Err(format!(
                "unknown expression type '{other}' (expected keyword or regex)"
            ))
        }
    };
    Ok(MatchRule {
        protocol,
        host,
        port,
        location,
        expr,
    })
}

fn parse_yaml_value_string(
    value: Option<serde_yaml::Value>,
    field: &str,
) -> Result<Option<String>, String> {
    match value {
        None | Some(serde_yaml::Value::Null) => Ok(None),
        Some(serde_yaml::Value::String(text)) => Ok(Some(text)),
        Some(other) => Err(format!("{field} must be a string, got {other:?}")),
    }
}

fn parse_yaml_port(value: Option<serde_yaml::Value>) -> Result<Option<u16>, String> {
    match value {
        None | Some(serde_yaml::Value::Null) => Ok(None),
        Some(serde_yaml::Value::String(text)) => {
            let trimmed = text.trim();
            if trimmed.is_empty() || trimmed == "*" {
                Ok(None)
            } else {
                parse_port_text(trimmed).map(Some)
            }
        }
        Some(serde_yaml::Value::Number(number)) => {
            let port = number
                .as_u64()
                .ok_or_else(|| format!("invalid port '{number}'"))?;
            if !(1..=65535).contains(&port) {
                return Err(format!("port {port} is out of range 1-65535"));
            }
            Ok(Some(port as u16))
        }
        Some(other) => Err(format!(
            "port must be a number, \"*\", or omitted, got {other:?}"
        )),
    }
}
