//! 自动解析五级降级：启用方案 → 未启用方案 → 启用字段 → 未启用字段 → 默认字段。
//! 方案按主机名（去端口、忽略大小写）全匹配其域名正则；命中方案即返回（不要求提取到值）。
//! 全部未命中时由 smart_parse 回退到全量候选提取。

use regex::RegexBuilder;

use super::extract::{self, CandidateField};
use super::model::{DefaultField, SessionConfig, SessionFieldDef, SessionLocation, SessionPlan};
use super::parse::ParsedRequest;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MatchSource {
    EnabledPlan,
    DisabledPlan,
    EnabledField,
    DisabledField,
    DefaultField,
}

impl MatchSource {
    pub fn key(self) -> &'static str {
        match self {
            Self::EnabledPlan => "enabledPlan",
            Self::DisabledPlan => "disabledPlan",
            Self::EnabledField => "enabledField",
            Self::DisabledField => "disabledField",
            Self::DefaultField => "defaultField",
        }
    }
}

#[derive(Debug, Clone)]
pub struct ParseOutcome {
    pub match_source: Option<MatchSource>,
    pub plan_name: Option<String>,
    pub fallback_to_all: bool,
    pub candidates: Vec<CandidateField>,
}

struct AutoResult {
    source: Option<MatchSource>,
    plan_name: Option<String>,
    candidates: Vec<CandidateField>,
}

pub fn smart_parse(parsed: &ParsedRequest, config: &SessionConfig) -> ParseOutcome {
    let auto = auto_parse(parsed, config);
    if auto.source.is_some() && !auto.candidates.is_empty() {
        let mut candidates = auto.candidates;
        for candidate in &mut candidates {
            candidate.auto_selected = true;
        }
        ParseOutcome {
            match_source: auto.source,
            plan_name: auto.plan_name,
            fallback_to_all: false,
            candidates,
        }
    } else {
        ParseOutcome {
            match_source: auto.source,
            plan_name: auto.plan_name,
            fallback_to_all: true,
            candidates: extract::extract_all(parsed),
        }
    }
}

fn auto_parse(parsed: &ParsedRequest, config: &SessionConfig) -> AutoResult {
    let host = parsed.host_name();
    if let Some(plan) = config
        .plans
        .iter()
        .find(|plan| plan.enabled && plan_matches(&host, plan))
    {
        return AutoResult {
            source: Some(MatchSource::EnabledPlan),
            plan_name: Some(plan.name.clone()),
            candidates: extract_by_plan(parsed, config, plan),
        };
    }
    if let Some(plan) = config
        .plans
        .iter()
        .find(|plan| !plan.enabled && plan_matches(&host, plan))
    {
        return AutoResult {
            source: Some(MatchSource::DisabledPlan),
            plan_name: Some(plan.name.clone()),
            candidates: extract_by_plan(parsed, config, plan),
        };
    }
    let candidates = extract_by_defs(parsed, config.field_defs.iter().filter(|def| def.enabled));
    if !candidates.is_empty() {
        return AutoResult {
            source: Some(MatchSource::EnabledField),
            plan_name: None,
            candidates,
        };
    }
    let candidates = extract_by_defs(parsed, config.field_defs.iter().filter(|def| !def.enabled));
    if !candidates.is_empty() {
        return AutoResult {
            source: Some(MatchSource::DisabledField),
            plan_name: None,
            candidates,
        };
    }
    let candidates = extract_by_defaults(parsed, config);
    if !candidates.is_empty() {
        return AutoResult {
            source: Some(MatchSource::DefaultField),
            plan_name: None,
            candidates,
        };
    }
    AutoResult {
        source: None,
        plan_name: None,
        candidates: Vec::new(),
    }
}

fn extract_by_plan(
    parsed: &ParsedRequest,
    config: &SessionConfig,
    plan: &SessionPlan,
) -> Vec<CandidateField> {
    let mut candidates = Vec::new();
    for id in &plan.field_ids {
        if let Some(def) = config.field_defs.iter().find(|def| &def.id == id) {
            push_candidate(parsed, def, &mut candidates);
            continue;
        }
        if let Some(field) = config.default_fields.iter().find(|field| &field.id == id) {
            push_default_candidate(parsed, field, &mut candidates);
        }
    }
    candidates
}

fn extract_by_defs<'a>(
    parsed: &ParsedRequest,
    defs: impl Iterator<Item = &'a SessionFieldDef>,
) -> Vec<CandidateField> {
    let mut candidates = Vec::new();
    for def in defs {
        push_candidate(parsed, def, &mut candidates);
    }
    candidates
}

fn extract_by_defaults(parsed: &ParsedRequest, config: &SessionConfig) -> Vec<CandidateField> {
    let mut candidates = Vec::new();
    for field in &config.default_fields {
        push_default_candidate(parsed, field, &mut candidates);
    }
    candidates
}

fn push_candidate(parsed: &ParsedRequest, def: &SessionFieldDef, out: &mut Vec<CandidateField>) {
    if let Some(value) = extract_value_by_expression(parsed, def.position, &def.expression) {
        if !value.is_empty() {
            out.push(CandidateField::new(
                &def.field_name,
                &value,
                def.position,
                &def.expression,
            ));
        }
    }
}

fn push_default_candidate(
    parsed: &ParsedRequest,
    field: &DefaultField,
    out: &mut Vec<CandidateField>,
) {
    if let Some(value) = extract_value_by_expression(parsed, field.location, &field.expression) {
        if !value.is_empty() {
            out.push(CandidateField::new(
                &field.name,
                &value,
                field.location,
                &field.expression,
            ));
        }
    }
}

pub(crate) fn extract_value_by_expression(
    parsed: &ParsedRequest,
    location: SessionLocation,
    expression: &str,
) -> Option<String> {
    match location {
        SessionLocation::Header => parsed.header(expression).map(str::to_string),
        SessionLocation::BodyJson => super::json_path::get_value(&parsed.body, expression),
        SessionLocation::BodyXml => super::xml_read::get_value(&parsed.body, expression),
        SessionLocation::BodyForm | SessionLocation::BodyUrlencoded => {
            extract::form_value(&parsed.body, expression)
        }
    }
}

fn plan_matches(host: &str, plan: &SessionPlan) -> bool {
    if plan.domain_patterns.is_empty() {
        return true;
    }
    plan.domain_patterns
        .iter()
        .any(|pattern| pattern_matches(host, pattern))
}

fn pattern_matches(host: &str, pattern: &str) -> bool {
    if pattern.trim().is_empty() {
        return true;
    }
    match RegexBuilder::new(&format!("^(?:{pattern})\\z"))
        .case_insensitive(true)
        .build()
    {
        Ok(regex) => regex.is_match(host),
        Err(_) => host.eq_ignore_ascii_case(pattern) || host.contains(pattern),
    }
}

#[cfg(test)]
#[path = "auto_parse_tests.rs"]
mod tests;
