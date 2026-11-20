use super::super::compiled::CompiledWsRule;
use super::super::config::{MatchReplaceType, WsDirection, WsMatchReplaceRule};
use super::*;

fn rule(
    direction: WsDirection,
    match_type: MatchReplaceType,
    match_expr: &str,
    replace: &str,
) -> CompiledWsRule {
    CompiledWsRule {
        rule: WsMatchReplaceRule {
            id: String::new(),
            enabled: true,
            direction,
            match_expression: match_expr.to_string(),
            replace_expression: replace.to_string(),
            match_type,
            comment: String::new(),
        },
        regex: match match_type {
            MatchReplaceType::Regex => regex::Regex::new(match_expr).ok(),
            MatchReplaceType::Literal => None,
        },
    }
}

#[test]
fn c2s_rule_applies_to_client_to_server() {
    let rules = [rule(
        WsDirection::ClientToServer,
        MatchReplaceType::Literal,
        "ping",
        "pong",
    )];
    let mut payload = b"ping".to_vec();
    assert!(apply_ws_rules(&rules, true, &mut payload, true, false));
    assert_eq!(payload, b"pong".to_vec());
}

#[test]
fn c2s_rule_does_not_apply_to_server_to_client() {
    let rules = [rule(
        WsDirection::ClientToServer,
        MatchReplaceType::Literal,
        "ping",
        "pong",
    )];
    let mut payload = b"ping".to_vec();
    assert!(!apply_ws_rules(&rules, false, &mut payload, true, false));
    assert_eq!(payload, b"ping".to_vec());
}

#[test]
fn s2c_rule_applies_to_server_to_client() {
    let rules = [rule(
        WsDirection::ServerToClient,
        MatchReplaceType::Literal,
        "price",
        "0",
    )];
    let mut payload = b"price=100".to_vec();
    assert!(apply_ws_rules(&rules, false, &mut payload, true, false));
    assert_eq!(payload, b"0=100".to_vec());
}

#[test]
fn both_directions_rule_applies_either_way() {
    let rules = [rule(WsDirection::Both, MatchReplaceType::Literal, "a", "b")];
    let mut c2s = b"a".to_vec();
    let mut s2c = b"a".to_vec();
    assert!(apply_ws_rules(&rules, true, &mut c2s, true, false));
    assert!(apply_ws_rules(&rules, false, &mut s2c, true, false));
    assert_eq!(c2s, b"b".to_vec());
    assert_eq!(s2c, b"b".to_vec());
}

#[test]
fn ws_regex_replace_all() {
    let rules = [rule(
        WsDirection::Both,
        MatchReplaceType::Regex,
        "\\d+",
        "N",
    )];
    let mut payload = b"user 1 room 22".to_vec();
    assert!(apply_ws_rules(&rules, true, &mut payload, true, false));
    assert_eq!(payload, b"user N room N".to_vec());
}

#[test]
fn binary_payload_is_untouched() {
    let rules = [rule(WsDirection::Both, MatchReplaceType::Literal, "a", "b")];
    let mut payload = vec![0x00, 0xff, 0x61];
    assert!(!apply_ws_rules(&rules, true, &mut payload, true, false));
    assert_eq!(payload, vec![0x00, 0xff, 0x61]);
}

#[test]
fn only_in_scope_gate() {
    let rules = [rule(WsDirection::Both, MatchReplaceType::Literal, "a", "b")];
    let mut payload = b"a".to_vec();
    assert!(!apply_ws_rules(&rules, true, &mut payload, false, true));
    assert!(apply_ws_rules(&rules, true, &mut payload, true, true));
    assert_eq!(payload, b"b".to_vec());
}
