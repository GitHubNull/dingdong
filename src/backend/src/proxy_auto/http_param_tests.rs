use super::super::compiled::CompiledHttpRule;
use super::super::config::{HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType};
use super::apply_http_request_rules;

fn rule(
    item: HttpRuleItem,
    match_type: MatchReplaceType,
    match_expr: &str,
    replace: &str,
) -> CompiledHttpRule {
    CompiledHttpRule {
        rule: HttpMatchReplaceRule {
            id: String::new(),
            enabled: true,
            item,
            name: String::new(),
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

fn req_parts(method: &str, uri: &str) -> http::request::Parts {
    let request = http::Request::builder()
        .method(method)
        .uri(uri)
        .body(())
        .unwrap();
    request.into_parts().0
}

#[test]
fn param_value_rule_rewrites_query() {
    let rules = [rule(
        HttpRuleItem::RequestParamValue,
        MatchReplaceType::Literal,
        "100",
        "999",
    )];
    let mut parts = req_parts("GET", "http://example.com/page?amount=100&other=7");
    let mut body = Vec::new();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.uri.query().unwrap(), "amount=999&other=7");
}

#[test]
fn param_name_rule_rewrites_query() {
    let rules = [rule(
        HttpRuleItem::RequestParamName,
        MatchReplaceType::Literal,
        "debug",
        "prod",
    )];
    let mut parts = req_parts("GET", "http://example.com/?debug=1");
    let mut body = Vec::new();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.uri.query().unwrap(), "prod=1");
}

#[test]
fn param_value_rule_rewrites_urlencoded_body() {
    let rules = [rule(
        HttpRuleItem::RequestParamValue,
        MatchReplaceType::Regex,
        "^admin$",
        "user",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    parts.headers.insert(
        "content-type",
        "application/x-www-form-urlencoded".parse().unwrap(),
    );
    let mut body = b"role=admin&keep=1".to_vec();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, b"role=user&keep=1".to_vec());
}

#[test]
fn param_rule_ignores_json_body() {
    let rules = [rule(
        HttpRuleItem::RequestParamValue,
        MatchReplaceType::Literal,
        "admin",
        "user",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    parts
        .headers
        .insert("content-type", "application/json".parse().unwrap());
    let mut body = b"{\"role\":\"admin\"}".to_vec();
    assert!(!apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, b"{\"role\":\"admin\"}".to_vec());
}
