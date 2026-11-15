use std::collections::HashMap;

use super::*;
use crate::intercept::rules::{BooleanOperator, InterceptHttpRule};

struct Sample {
    request_headers: HashMap<String, String>,
    request_body: Vec<u8>,
    response_body: Vec<u8>,
    in_scope: bool,
    modified: bool,
    intercepted: bool,
}

impl Sample {
    fn new() -> Self {
        Self {
            request_headers: HashMap::from([
                ("Cookie".to_string(), "sid=abc".to_string()),
                ("X-Test".to_string(), "one".to_string()),
            ]),
            request_body: b"user=alice".to_vec(),
            response_body: b"created".to_vec(),
            in_scope: true,
            modified: false,
            intercepted: false,
        }
    }

    fn input(&self) -> RuleInput<'_> {
        RuleInput {
            request: RequestFacts {
                method: "POST",
                url: "https://api.example.com/app.js?q=hello&page=2",
                host: "api.example.com",
                scheme: "https",
                client_ip: "10.0.0.5",
                listener_port: 8888,
                headers: &self.request_headers,
                body: &self.request_body,
                content_type: "application/x-www-form-urlencoded",
                in_scope: self.in_scope,
            },
            response: Some(ResponseFacts {
                body: &self.response_body,
                content_type: "text/plain",
                status: 201,
            }),
            request_was_modified: self.modified,
            request_was_intercepted: self.intercepted,
        }
    }
}

fn rule(
    match_type: MatchType,
    relationship: MatchRelationship,
    condition: &str,
) -> InterceptHttpRule {
    InterceptHttpRule {
        id: "rule".to_string(),
        enabled: true,
        operator: BooleanOperator::And,
        match_type,
        relationship,
        condition: condition.to_string(),
    }
}

fn evaluate(phase: RulePhase, rules: Vec<InterceptHttpRule>, sample: &Sample) -> bool {
    let mut config = InterceptConfig::default();
    if phase == RulePhase::Request {
        config.request.rules = rules;
    } else {
        config.response.enabled = true;
        config.response.rules = rules;
    }
    CompiledRules::compile(&config).evaluate(phase, &sample.input())
}

#[test]
fn empty_or_disabled_section_semantics() {
    let sample = Sample::new();
    assert!(evaluate(RulePhase::Request, Vec::new(), &sample));
    let mut config = InterceptConfig::default();
    config.request.enabled = false;
    assert!(!CompiledRules::compile(&config).evaluate(RulePhase::Request, &sample.input()));

    let mut disabled = rule(MatchType::Url, MatchRelationship::Matches, "nope");
    disabled.enabled = false;
    assert!(evaluate(RulePhase::Request, vec![disabled], &sample));
}

#[test]
fn request_match_types_are_covered() {
    let sample = Sample::new();
    let cases = [
        (MatchType::DomainName, r"^api\.example\.com$"),
        (MatchType::IpAddress, r"^10\.0\.0\.5$"),
        (MatchType::Protocol, "^https$"),
        (MatchType::HttpMethod, "^POST$"),
        (MatchType::Url, r"example\.com/app"),
        (MatchType::FileExtension, "^js$"),
        (MatchType::CookieName, "^sid$"),
        (MatchType::CookieValue, "^abc$"),
        (MatchType::AnyHeader, "X-Test: one"),
        (MatchType::Body, "alice"),
        (MatchType::ParamName, "^user$"),
        (MatchType::ParamValue, "^alice$"),
        (MatchType::ContentTypeHeader, "urlencoded"),
        (MatchType::ListenerPort, "^8888$"),
    ];
    for (match_type, condition) in cases {
        assert!(
            evaluate(
                RulePhase::Request,
                vec![rule(match_type, MatchRelationship::Matches, condition)],
                &sample
            ),
            "match type {match_type:?} failed"
        );
    }
}

#[test]
fn response_match_types_use_response_side() {
    let sample = Sample::new();
    for (match_type, condition) in [
        (MatchType::StatusCode, "^201$"),
        (MatchType::Body, "created"),
        (MatchType::ContentTypeHeader, "plain"),
        (MatchType::DomainName, "example"),
    ] {
        assert!(evaluate(
            RulePhase::Response,
            vec![rule(match_type, MatchRelationship::Matches, condition)],
            &sample
        ));
    }
    assert!(!evaluate(
        RulePhase::Response,
        vec![rule(
            MatchType::StatusCode,
            MatchRelationship::Matches,
            "200"
        )],
        &sample
    ));
}

#[test]
fn relationships_and_and_or_chain_work() {
    let mut sample = Sample::new();
    assert!(evaluate(
        RulePhase::Request,
        vec![rule(
            MatchType::Url,
            MatchRelationship::DoesNotMatch,
            "nomatch"
        )],
        &sample
    ));
    assert!(!evaluate(
        RulePhase::Request,
        vec![rule(
            MatchType::Url,
            MatchRelationship::DoesNotMatch,
            "example"
        )],
        &sample
    ));
    assert!(evaluate(
        RulePhase::Request,
        vec![rule(MatchType::Url, MatchRelationship::InTargetScope, "")],
        &sample
    ));
    sample.in_scope = false;
    assert!(!evaluate(
        RulePhase::Request,
        vec![rule(MatchType::Url, MatchRelationship::InTargetScope, "")],
        &sample
    ));

    sample = Sample::new();
    assert!(!evaluate(
        RulePhase::Request,
        vec![rule(MatchType::Request, MatchRelationship::WasModified, "")],
        &sample
    ));
    sample.modified = true;
    sample.intercepted = true;
    assert!(evaluate(
        RulePhase::Request,
        vec![rule(MatchType::Request, MatchRelationship::WasModified, "")],
        &sample
    ));
    assert!(evaluate(
        RulePhase::Response,
        vec![rule(
            MatchType::Request,
            MatchRelationship::WasIntercepted,
            ""
        )],
        &sample
    ));

    let mut and_rule = rule(MatchType::DomainName, MatchRelationship::Matches, "nomatch");
    and_rule.operator = BooleanOperator::And;
    let mut or_rule = rule(MatchType::HttpMethod, MatchRelationship::Matches, "^POST$");
    or_rule.operator = BooleanOperator::Or;
    assert!(evaluate(
        RulePhase::Request,
        vec![
            rule(MatchType::Url, MatchRelationship::Matches, "example"),
            and_rule.clone(),
            or_rule.clone()
        ],
        &sample
    ));
    or_rule.enabled = false;
    assert!(!evaluate(
        RulePhase::Request,
        vec![
            rule(MatchType::Url, MatchRelationship::Matches, "example"),
            and_rule,
            or_rule
        ],
        &sample
    ));
}
