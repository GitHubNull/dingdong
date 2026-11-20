use super::super::compiled::CompiledHttpRule;
use super::super::config::{HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType};
use super::apply_header_rule;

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

fn header_value(headers: &http::HeaderMap, name: &str) -> String {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string()
}

#[test]
fn request_header_regex_replaces_line() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Regex,
        "^User-Agent:.*$",
        "User-Agent: CustomAgent/1.0",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts
        .headers
        .insert("user-agent", "Mozilla/5.0".parse().unwrap());
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(
        header_value(&parts.headers, "user-agent"),
        "CustomAgent/1.0"
    );
}

#[test]
fn request_header_regex_delete_with_empty_replace() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Regex,
        "^Referer:.*$",
        "",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts
        .headers
        .insert("referer", "http://evil/".parse().unwrap());
    parts.headers.insert("accept", "*/*".parse().unwrap());
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert!(!parts.headers.contains_key("referer"));
    assert!(parts.headers.contains_key("accept"));
}

#[test]
fn request_header_literal_matches_name_case_insensitively() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "x-custom",
        "X-Custom: replaced",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts
        .headers
        .insert("X-CUSTOM", "original".parse().unwrap());
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(header_value(&parts.headers, "x-custom"), "replaced");
}

#[test]
fn request_header_literal_delete() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "if-none-match",
        "",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts
        .headers
        .insert("if-none-match", "abc".parse().unwrap());
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert!(!parts.headers.contains_key("if-none-match"));
}

#[test]
fn request_header_literal_full_line_matches_burp_preset_form() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "User-Agent: Mozilla/5.0 (Linux; Android 10; Pixel)",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts.headers.insert(
        "user-agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64)".parse().unwrap(),
    );
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(
        header_value(&parts.headers, "user-agent"),
        "Mozilla/5.0 (Linux; Android 10; Pixel)"
    );
}

#[test]
fn request_header_literal_full_line_keeps_when_value_differs() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "User-Agent: replaced",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts
        .headers
        .insert("user-agent", "curl/8.5.0".parse().unwrap());
    assert!(!apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(header_value(&parts.headers, "user-agent"), "curl/8.5.0");
}

#[test]
fn request_header_literal_full_line_lowercase_form_matches() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "user-agent: old",
        "User-Agent: new",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    parts.headers.insert("user-agent", "old".parse().unwrap());
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(header_value(&parts.headers, "user-agent"), "new");
}

#[test]
fn request_header_empty_match_adds_header() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "",
        "X-Added: yes",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    assert!(apply_header_rule(&rules[0], &mut parts.headers));
    assert_eq!(header_value(&parts.headers, "x-added"), "yes");
}

#[test]
fn header_add_invalid_line_is_noop() {
    let rules = [rule(
        HttpRuleItem::RequestHeader,
        MatchReplaceType::Literal,
        "",
        "no colon",
    )];
    let mut parts = req_parts("GET", "http://example.com/");
    assert!(!apply_header_rule(&rules[0], &mut parts.headers));
}
