use std::collections::HashSet;
use std::fmt;

use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchFilterConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default)]
    pub simple: String,
    #[serde(default)]
    pub yaml: String,
}

impl Default for MatchFilterConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            mode: default_mode(),
            simple: String::new(),
            yaml: String::new(),
        }
    }
}

fn default_mode() -> String {
    "simple".to_string()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchValidationIssue {
    pub line: Option<u32>,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchValidation {
    pub rule_count: usize,
    pub errors: Vec<MatchValidationIssue>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MatchCompileError {
    pub errors: Vec<MatchValidationIssue>,
}

impl fmt::Display for MatchCompileError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let message = self
            .errors
            .iter()
            .map(|issue| match issue.line {
                Some(line) => format!("line {line}: {}", issue.message),
                None => issue.message.clone(),
            })
            .collect::<Vec<_>>()
            .join("; ");
        formatter.write_str(&message)
    }
}

impl std::error::Error for MatchCompileError {}

#[derive(Debug, Clone)]
pub struct MatchRule {
    pub protocol: Option<bool>,
    pub host: Option<String>,
    pub port: Option<u16>,
    pub location: MatchLocation,
    pub expr: MatchExpr,
}

#[derive(Debug, Clone)]
pub enum MatchLocation {
    Any,
    Path,
    Query,
    QueryKey(String),
    Header,
    HeaderName(String),
    Json,
    JsonPath(String),
    Xml,
    XmlPath(String),
    Form,
    FormKey(String),
    Body,
}

#[derive(Debug, Clone)]
pub enum MatchExpr {
    Keyword {
        value: String,
        ignore_case: bool,
        full: bool,
    },
    Regex {
        regex: Regex,
        pattern: String,
        ignore_case: bool,
    },
}

impl MatchExpr {
    pub(super) fn matches_value(&self, value: &str) -> bool {
        match self {
            Self::Keyword {
                value: keyword,
                ignore_case,
                full,
            } => {
                if *ignore_case {
                    let actual = value.to_lowercase();
                    let expected = keyword.to_lowercase();
                    if *full {
                        actual == expected
                    } else {
                        actual.contains(&expected)
                    }
                } else if *full {
                    value == keyword
                } else {
                    value.contains(keyword)
                }
            }
            Self::Regex { regex, .. } => regex.is_match(value),
        }
    }

    fn canonical(&self) -> String {
        match self {
            Self::Keyword {
                value,
                ignore_case,
                full,
            } => format!("keyword|{ignore_case}|{full}|{value}"),
            Self::Regex {
                pattern,
                ignore_case,
                ..
            } => format!("regex|{ignore_case}|{pattern}"),
        }
    }
}

impl MatchLocation {
    pub(super) fn needs_bodies(&self) -> bool {
        matches!(
            self,
            Self::Any
                | Self::Json
                | Self::JsonPath(_)
                | Self::Xml
                | Self::XmlPath(_)
                | Self::Form
                | Self::FormKey(_)
                | Self::Body
        )
    }

    fn canonical(&self) -> String {
        match self {
            Self::Any => "*".to_string(),
            Self::Path => "path".to_string(),
            Self::Query => "query".to_string(),
            Self::QueryKey(key) => format!("query:{key}"),
            Self::Header => "header".to_string(),
            Self::HeaderName(name) => format!("header:{name}"),
            Self::Json => "json".to_string(),
            Self::JsonPath(path) => format!("json:{path}"),
            Self::Xml => "xml".to_string(),
            Self::XmlPath(path) => format!("xml:{path}"),
            Self::Form => "form".to_string(),
            Self::FormKey(key) => format!("form:{key}"),
            Self::Body => "body".to_string(),
        }
    }
}

impl MatchRule {
    fn canonical_key(&self) -> String {
        format!(
            "{:?}|{:?}|{:?}|{}|{}",
            self.protocol,
            self.host,
            self.port,
            self.location.canonical(),
            self.expr.canonical()
        )
    }
}

#[derive(Debug, Clone)]
pub struct MatchMatcher {
    rules: Vec<MatchRule>,
}

impl MatchMatcher {
    pub fn matches(&self, record: &crate::db::queries::FilterRecord) -> bool {
        self.rules.iter().any(|rule| rule.matches(record))
    }

    pub fn needs_bodies(&self) -> bool {
        self.rules.iter().any(|rule| rule.location.needs_bodies())
    }

    #[cfg(test)]
    pub fn rule_count(&self) -> usize {
        self.rules.len()
    }
}

struct CompileOutcome {
    rules: Vec<MatchRule>,
    errors: Vec<MatchValidationIssue>,
}

pub fn compile_match_matcher(
    config: &MatchFilterConfig,
) -> Result<Option<MatchMatcher>, MatchCompileError> {
    let outcome = compile_config(config);
    if !outcome.errors.is_empty() {
        return Err(MatchCompileError {
            errors: outcome.errors,
        });
    }
    Ok(Some(MatchMatcher {
        rules: outcome.rules,
    }))
}

pub fn validate_match_config(config: &MatchFilterConfig) -> MatchValidation {
    let outcome = compile_config(config);
    MatchValidation {
        rule_count: outcome.rules.len(),
        errors: outcome.errors,
    }
}

fn compile_config(config: &MatchFilterConfig) -> CompileOutcome {
    use super::match_parse::parse_simple;
    use super::match_yaml::parse_yaml;

    let (parsed, mut errors) = match config.mode.trim().to_ascii_lowercase().as_str() {
        "" | "simple" => parse_simple(&config.simple),
        "yaml" => parse_yaml(&config.yaml),
        other => {
            let error = issue(
                None,
                format!("unsupported match config mode '{other}' (expected simple or yaml)"),
            );
            (Vec::new(), vec![error])
        }
    };
    let rules = deduplicate(parsed);
    if errors.is_empty() && rules.is_empty() {
        errors.push(issue(None, "match configuration contains no rules"));
    }
    CompileOutcome { rules, errors }
}

pub(super) fn issue(line: Option<u32>, message: impl Into<String>) -> MatchValidationIssue {
    MatchValidationIssue {
        line,
        message: message.into(),
    }
}

fn deduplicate(rules: Vec<MatchRule>) -> Vec<MatchRule> {
    let mut seen = HashSet::with_capacity(rules.len());
    let mut unique = Vec::with_capacity(rules.len());
    for rule in rules {
        if seen.insert(rule.canonical_key()) {
            unique.push(rule);
        }
    }
    unique
}

#[cfg(test)]
#[path = "match_rule_tests.rs"]
mod tests;
