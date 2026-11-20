use super::super::compiled::CompiledHttpRule;
use super::super::config::{HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType};
use super::*;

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

fn res_parts() -> http::response::Parts {
    let response = http::Response::builder().status(200).body(()).unwrap();
    response.into_parts().0
}

fn header_value(headers: &http::HeaderMap, name: &str) -> String {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string()
}

#[test]
fn request_body_regex_replaces_all_occurrences() {
    let rules = [rule(
        HttpRuleItem::RequestBody,
        MatchReplaceType::Regex,
        "token=[a-z]+",
        "token=REDACTED",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    let mut body = b"token=abc and token=def".to_vec();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, b"token=REDACTED and token=REDACTED".to_vec());
}

#[test]
fn request_body_literal_replace() {
    let rules = [rule(
        HttpRuleItem::RequestBody,
        MatchReplaceType::Literal,
        "secret",
        "x",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    let mut body = b"a secret b".to_vec();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, b"a x b".to_vec());
}

#[test]
fn request_body_rule_skips_non_utf8() {
    let rules = [rule(
        HttpRuleItem::RequestBody,
        MatchReplaceType::Literal,
        "a",
        "b",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    let mut body = vec![0xff, 0xfe, 0x61];
    assert!(!apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, vec![0xff, 0xfe, 0x61]);
}

#[test]
fn request_body_rule_skips_oversized_body() {
    let rules = [rule(
        HttpRuleItem::RequestBody,
        MatchReplaceType::Literal,
        "a",
        "b",
    )];
    let mut parts = req_parts("POST", "http://example.com/");
    let mut body = vec![b'a'; MAX_BODY_RULE_BYTES + 1];
    assert!(!apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body.len(), MAX_BODY_RULE_BYTES + 1);
}

#[test]
fn first_line_rule_rewrites_path() {
    let rules = [rule(
        HttpRuleItem::RequestFirstLine,
        MatchReplaceType::Regex,
        "/old",
        "/new",
    )];
    let mut parts = req_parts("GET", "http://example.com/old?x=1");
    let mut body = Vec::new();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.uri.path(), "/new");
    assert_eq!(parts.uri.query().unwrap(), "x=1");
}

#[test]
fn first_line_rule_rewrites_method() {
    let rules = [rule(
        HttpRuleItem::RequestFirstLine,
        MatchReplaceType::Regex,
        "^GET",
        "POST",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    let mut body = Vec::new();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.method, "POST");
}

#[test]
fn first_line_rule_invalid_result_is_skipped() {
    let rules = [rule(
        HttpRuleItem::RequestFirstLine,
        MatchReplaceType::Regex,
        "^GET /$",
        "!!! not-a-method",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    let mut body = Vec::new();
    assert!(!apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.method, "GET");
}

#[test]
fn only_in_scope_gate_skips_out_of_scope() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "x-a",
        "",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts.headers.insert("x-a", "1".parse().unwrap());
    let mut body = Vec::new();
    assert!(!apply_http_request_rules(
        &rules, &mut parts, &mut body, false, true
    ));
    assert!(parts.headers.contains_key("x-a"));
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, true
    ));
    assert!(!parts.headers.contains_key("x-a"));
}

#[test]
fn response_header_and_body_rules_apply() {
    let rules = [
        rule(
            HttpRuleItem::ResponseHeader,
            MatchReplaceType::Regex,
            "^Server:.*$",
            "Server: fake",
        ),
        rule(
            HttpRuleItem::ResponseBody,
            MatchReplaceType::Literal,
            "hello",
            "goodbye",
        ),
    ];
    let mut parts = res_parts();
    parts.headers.insert("server", "nginx".parse().unwrap());
    let mut body = b"hello world".to_vec();
    assert!(apply_http_response_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(header_value(&parts.headers, "server"), "fake");
    assert_eq!(body, b"goodbye world".to_vec());
}

#[test]
fn response_rules_ignore_request_phase_items() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "x-a",
        "",
    )];
    let mut parts = res_parts();
    parts.headers.insert("x-a", "1".parse().unwrap());
    let mut body = Vec::new();
    assert!(!apply_http_response_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert!(parts.headers.contains_key("x-a"));
}

#[test]
fn multiple_rules_apply_in_order() {
    let rules = [
        rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "a",
            "b",
        ),
        rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "b",
            "c",
        ),
    ];
    let mut parts = req_parts("POST", "http://example.com/");
    let mut body = b"a".to_vec();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(body, b"c".to_vec());
}

#[test]
fn http2_first_line_rule_uses_pseudo_form() {
    let rules = [rule(
        HttpRuleItem::RequestFirstLine,
        MatchReplaceType::Regex,
        "/api",
        "/v2/api",
    )];
    let request = http::Request::builder()
        .method("GET")
        .uri("http://example.com/api")
        .version(http::Version::HTTP_2)
        .body(())
        .unwrap();
    let (mut parts, _) = request.into_parts();
    let mut body = Vec::new();
    assert!(apply_http_request_rules(
        &rules, &mut parts, &mut body, true, false
    ));
    assert_eq!(parts.uri.path(), "/v2/api");
}
