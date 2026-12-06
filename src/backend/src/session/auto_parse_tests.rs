use super::{pattern_matches, smart_parse, MatchSource};
use crate::session::model::{SessionConfig, SessionFieldDef, SessionLocation, SessionPlan};
use crate::session::parse::{parse_raw_http, ParsedRequest};

fn parse(raw: &str) -> ParsedRequest {
    parse_raw_http(raw).expect("raw request should parse")
}

fn def(
    id: &str,
    name: &str,
    location: SessionLocation,
    expression: &str,
    enabled: bool,
) -> SessionFieldDef {
    SessionFieldDef {
        id: id.to_string(),
        field_name: name.to_string(),
        position: location,
        expression: expression.to_string(),
        remark: String::new(),
        enabled,
    }
}

fn plan(name: &str, enabled: bool, patterns: &[&str], ids: &[&str]) -> SessionPlan {
    SessionPlan {
        id: format!("{name}-id"),
        name: name.to_string(),
        description: String::new(),
        enabled,
        domain_patterns: patterns.iter().map(|value| value.to_string()).collect(),
        field_ids: ids.iter().map(|value| value.to_string()).collect(),
    }
}

fn config_with(defs: Vec<SessionFieldDef>, plans: Vec<SessionPlan>) -> SessionConfig {
    SessionConfig {
        field_defs: defs,
        plans,
        ..SessionConfig::default()
    }
}

const PLAN_REQUEST: &str =
    "GET /api HTTP/1.1\r\nHost: api.test:8080\r\nX-Token: abc\r\nX-Trace: t\r\n\r\n";

#[test]
fn plan_can_reference_builtin_default_fields() {
    let request = "GET /api HTTP/1.1\r\nHost: api.test\r\nAuthorization: Bearer abc\r\n\r\n";
    let config = config_with(
        vec![],
        vec![plan(
            "API",
            true,
            &["api\\.test"],
            &["builtin:header:Authorization"],
        )],
    );
    let outcome = smart_parse(&parse(request), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledPlan));
    assert_eq!(outcome.candidates.len(), 1);
    assert_eq!(outcome.candidates[0].value, "Bearer abc");
    assert!(outcome.candidates[0].auto_selected);
}

#[test]
fn plan_can_reference_custom_default_fields() {
    let mut config = config_with(
        vec![],
        vec![plan("API", true, &["api\\.test"], &["custom-token"])],
    );
    config
        .default_fields
        .push(crate::session::model::DefaultField {
            id: "custom-token".to_string(),
            name: "X-Token".to_string(),
            location: SessionLocation::Header,
            expression: "X-Token".to_string(),
            builtin: false,
            sort_order: 99,
        });
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledPlan));
    assert_eq!(outcome.candidates.len(), 1);
    assert_eq!(outcome.candidates[0].value, "abc");
    assert!(outcome.candidates[0].auto_selected);
}

#[test]
fn enabled_plan_wins_and_marks_all_candidates() {
    let config = config_with(
        vec![def(
            "f1",
            "X-Token",
            SessionLocation::Header,
            "X-Token",
            true,
        )],
        vec![
            plan("API", true, &["api\\.test"], &["f1"]),
            plan("Other", false, &["api\\.test"], &["f1"]),
        ],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledPlan));
    assert_eq!(outcome.plan_name.as_deref(), Some("API"));
    assert!(!outcome.fallback_to_all);
    assert_eq!(outcome.candidates.len(), 1);
    assert_eq!(outcome.candidates[0].name, "X-Token");
    assert_eq!(outcome.candidates[0].value, "abc");
    assert!(outcome.candidates[0].auto_selected);
}

#[test]
fn disabled_plan_used_when_no_enabled_plan_matches() {
    let config = config_with(
        vec![def(
            "f1",
            "X-Token",
            SessionLocation::Header,
            "X-Token",
            true,
        )],
        vec![plan("Off", false, &["api\\.test"], &["f1"])],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::DisabledPlan));
    assert_eq!(outcome.plan_name.as_deref(), Some("Off"));
    assert!(!outcome.fallback_to_all);
}

#[test]
fn enabled_fields_beat_disabled_fields() {
    let config = config_with(
        vec![
            def(
                "e1",
                "Enabled-Token",
                SessionLocation::Header,
                "X-Token",
                true,
            ),
            def(
                "d1",
                "Disabled-Token",
                SessionLocation::Header,
                "X-Token",
                false,
            ),
        ],
        vec![],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledField));
    assert_eq!(outcome.candidates.len(), 1);
    assert_eq!(outcome.candidates[0].name, "Enabled-Token");
}

#[test]
fn disabled_fields_beat_default_fields() {
    let config = config_with(
        vec![def(
            "d1",
            "Disabled-Token",
            SessionLocation::Header,
            "X-Token",
            false,
        )],
        vec![],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::DisabledField));
    assert_eq!(outcome.candidates[0].name, "Disabled-Token");
}

#[test]
fn default_fields_match_builtin_headers() {
    let config = config_with(vec![], vec![]);
    let request = parse("GET / HTTP/1.1\r\nHost: a.test\r\nCookie: sid=1\r\n\r\n");
    let outcome = smart_parse(&request, &config);
    assert_eq!(outcome.match_source, Some(MatchSource::DefaultField));
    assert_eq!(outcome.candidates[0].name, "Cookie");
    assert_eq!(outcome.candidates[0].value, "sid=1");
}

#[test]
fn falls_back_to_all_candidates_when_nothing_matches() {
    let config = config_with(vec![], vec![]);
    let request = parse(
        "POST / HTTP/1.1\r\nHost: a.test\r\nX-Trace: t\r\nContent-Type: text/plain\r\n\r\nhello",
    );
    let outcome = smart_parse(&request, &config);
    assert_eq!(outcome.match_source, None);
    assert!(outcome.fallback_to_all);
    assert_eq!(outcome.candidates.len(), 1);
    assert_eq!(outcome.candidates[0].name, "X-Trace");
}

#[test]
fn plan_without_extracted_fields_falls_back_but_keeps_plan_source() {
    let config = config_with(
        vec![],
        vec![plan("Empty", true, &["api\\.test"], &["missing"])],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledPlan));
    assert_eq!(outcome.plan_name.as_deref(), Some("Empty"));
    assert!(outcome.fallback_to_all);
    assert!(outcome
        .candidates
        .iter()
        .any(|candidate| candidate.name == "X-Token"));
}

#[test]
fn plan_without_patterns_matches_every_host() {
    let config = config_with(
        vec![def(
            "f1",
            "X-Token",
            SessionLocation::Header,
            "X-Token",
            true,
        )],
        vec![plan("Any", true, &[], &["f1"])],
    );
    let outcome = smart_parse(&parse(PLAN_REQUEST), &config);
    assert_eq!(outcome.match_source, Some(MatchSource::EnabledPlan));
}

#[test]
fn pattern_matching_is_full_and_case_insensitive() {
    assert!(pattern_matches("api.test", "api\\.test"));
    assert!(pattern_matches("api.test", "API\\.TEST"));
    assert!(!pattern_matches("xapi.test", "api\\.test"));
    assert!(pattern_matches("anything", "  "));
    assert!(pattern_matches("x[api.test", "[api"));
    assert!(pattern_matches("[API", "[api"));
}
