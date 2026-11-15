use std::collections::HashMap;

use regex::Regex;

use super::conditions;
use super::rules::{
    BooleanOperator, InterceptConfig, InterceptHttpRule, MatchRelationship, MatchType, RulePhase,
    RuleSection,
};

pub struct RequestFacts<'a> {
    pub method: &'a str,
    pub url: &'a str,
    pub host: &'a str,
    pub scheme: &'a str,
    pub client_ip: &'a str,
    pub listener_port: u16,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
    pub content_type: &'a str,
    pub in_scope: bool,
}

pub struct ResponseFacts<'a> {
    pub body: &'a [u8],
    pub content_type: &'a str,
    pub status: u16,
}

pub struct RuleInput<'a> {
    pub request: RequestFacts<'a>,
    pub response: Option<ResponseFacts<'a>>,
    pub request_was_modified: bool,
    pub request_was_intercepted: bool,
}

struct CompiledRule {
    rule: InterceptHttpRule,
    regex: Option<Regex>,
}

impl CompiledRule {
    fn compile(rule: &InterceptHttpRule) -> Self {
        let regex = rule
            .relationship
            .requires_condition()
            .then(|| Regex::new(&rule.condition).ok())
            .flatten();
        Self {
            rule: rule.clone(),
            regex,
        }
    }

    fn matches(&self, input: &RuleInput<'_>, phase: RulePhase) -> bool {
        match self.rule.relationship {
            MatchRelationship::WasModified => input.request_was_modified,
            MatchRelationship::WasIntercepted => input.request_was_intercepted,
            MatchRelationship::InTargetScope => input.request.in_scope,
            MatchRelationship::Matches | MatchRelationship::DoesNotMatch => {
                let Some(regex) = &self.regex else {
                    return false;
                };
                let values = candidates(self.rule.match_type, input, phase);
                let matched = values.iter().any(|value| regex.is_match(value));
                if self.rule.relationship == MatchRelationship::DoesNotMatch {
                    !matched
                } else {
                    matched
                }
            }
        }
    }
}

#[derive(Default)]
struct CompiledSection {
    enabled: bool,
    rules: Vec<CompiledRule>,
}

impl CompiledSection {
    fn compile(section: &RuleSection) -> Self {
        Self {
            enabled: section.enabled,
            rules: section
                .rules
                .iter()
                .filter(|rule| rule.enabled)
                .map(CompiledRule::compile)
                .collect(),
        }
    }

    fn evaluate(&self, input: &RuleInput<'_>, phase: RulePhase) -> bool {
        if !self.enabled {
            return false;
        }
        let mut result: Option<bool> = None;
        for compiled in &self.rules {
            let value = compiled.matches(input, phase);
            result = Some(match (result, compiled.rule.operator) {
                (None, _) => value,
                (Some(previous), BooleanOperator::And) => previous && value,
                (Some(previous), BooleanOperator::Or) => previous || value,
            });
        }
        result.unwrap_or(true)
    }
}

#[derive(Default)]
pub struct CompiledRules {
    request: CompiledSection,
    response: CompiledSection,
}
impl CompiledRules {
    pub fn compile(config: &InterceptConfig) -> Self {
        Self {
            request: CompiledSection::compile(&config.request),
            response: CompiledSection::compile(&config.response),
        }
    }

    pub fn evaluate(&self, phase: RulePhase, input: &RuleInput<'_>) -> bool {
        match phase {
            RulePhase::Request => self.request.evaluate(input, phase),
            RulePhase::Response => self.response.evaluate(input, phase),
        }
    }
}

fn candidates(match_type: MatchType, input: &RuleInput<'_>, phase: RulePhase) -> Vec<String> {
    let request = &input.request;
    match match_type {
        MatchType::DomainName => vec![request.host.to_string()],
        MatchType::IpAddress => vec![request.client_ip.to_string()],
        MatchType::Protocol => vec![request.scheme.to_string()],
        MatchType::HttpMethod => vec![request.method.to_string()],
        MatchType::Url => vec![request.url.to_string()],
        MatchType::FileExtension => vec![conditions::file_extension(request.url)],
        MatchType::CookieName => conditions::cookie_values(request.headers, false),
        MatchType::CookieValue => conditions::cookie_values(request.headers, true),
        MatchType::AnyHeader => conditions::header_lines(request.headers),
        MatchType::Body => match phase {
            RulePhase::Request => vec![conditions::body_text(request.body)],
            RulePhase::Response => input
                .response
                .as_ref()
                .map(|response| vec![conditions::body_text(response.body)])
                .unwrap_or_default(),
        },
        MatchType::ParamName => {
            conditions::param_pairs(request.url, request.content_type, request.body)
                .into_iter()
                .map(|(name, _)| name)
                .collect()
        }
        MatchType::ParamValue => {
            conditions::param_pairs(request.url, request.content_type, request.body)
                .into_iter()
                .map(|(_, value)| value)
                .collect()
        }
        MatchType::ContentTypeHeader => match phase {
            RulePhase::Request => vec![request.content_type.to_string()],
            RulePhase::Response => input
                .response
                .as_ref()
                .map(|response| vec![response.content_type.to_string()])
                .unwrap_or_default(),
        },
        MatchType::ListenerPort => vec![request.listener_port.to_string()],
        MatchType::StatusCode => input
            .response
            .as_ref()
            .map(|response| vec![response.status.to_string()])
            .unwrap_or_default(),
        MatchType::Request => Vec::new(),
    }
}

#[cfg(test)]
#[path = "matcher_tests.rs"]
mod tests;
