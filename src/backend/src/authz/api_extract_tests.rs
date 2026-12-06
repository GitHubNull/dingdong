//! API 提取引擎单元测试。

use super::super::api_rule::ApiRule;
use super::*;

fn rule(source: &str, method: &str, expression: &str, priority: i64) -> ApiRule {
    ApiRule {
        source: source.to_string(),
        method: method.to_string(),
        expression: expression.to_string(),
        priority,
        ..Default::default()
    }
}

fn input<'a>(
    url: &str,
    headers: &str,
    body: &'a [u8],
    content_type: Option<&'a str>,
) -> ExtractInput<'a> {
    ExtractInput::from_url_parts(url, headers, body, content_type)
}

#[test]
fn regex_with_capture_group_wins() {
    let rules = [rule("URL_PATH", "REGEX", r"^/api/v1/users/\d+/detail$", 1)];
    let rules2 = [rule("URL_PATH", "REGEX", r"^(/api/v\d+/users)/\d+", 1)];
    let input = input("https://a.com/api/v1/users/123/detail", "", b"", None);
    assert_eq!(extract_api(&input, &rules), "/api/v1/users/123/detail");
    assert_eq!(extract_api(&input, &rules2), "/api/v1/users");
}

#[test]
fn first_match_wins_by_priority() {
    let rules = [
        rule("URL_PATH", "REGEX", r"(/api)/.*", 2),
        rule("URL_PATH", "REGEX", r"(/api/v\d+)", 1),
    ];
    let input = input("https://a.com/api/v2/orders", "", b"", None);
    assert_eq!(extract_api(&input, &rules), "/api/v2");
}

#[test]
fn falls_back_to_path_when_no_rule_matches() {
    let rules = [rule("URL_PATH", "REGEX", "^/nomatch", 1)];
    let input = input("https://a.com/api/x?p=1", "", b"", None);
    assert_eq!(extract_api(&input, &rules), "/api/x");
    let empty: [ApiRule; 0] = [];
    assert_eq!(extract_api(&input, &empty), "/api/x");
}

#[test]
fn substr_variants() {
    assert_eq!(
        substr_extract("0,10", "/api/v1/users/123"),
        Some("/api/v1/us".to_string())
    );
    assert_eq!(
        substr_extract("5,END", "/api/v1/users"),
        Some("v1/users".to_string())
    );
    assert_eq!(
        substr_extract("4,-3", "/api/v1/users"),
        Some("/v1/us".to_string())
    );
    assert_eq!(substr_extract("99,END", "short"), None);
    assert_eq!(substr_extract("bad", "text"), None);
}

#[test]
fn header_rules() {
    let headers = "Host: example.com\nX-Api-Path: /v9/login";
    // REGEX 逐行匹配
    let rules = [rule("HEADER", "REGEX", r"X-Api-Path: (\S+)", 1)];
    let input = input("https://a.com/", headers, b"", None);
    assert_eq!(extract_api(&input, &rules), "/v9/login");
    // SUBSTR 三段式：按名取值截取
    let rules = [rule("HEADER", "SUBSTR", "X-Api-Path,0,3", 1)];
    assert_eq!(extract_api(&input, &rules), "/v9");
}

#[test]
fn body_json_path_and_guards() {
    let body = br#"{"api": "login", "deep": {"x": 1}}"#;
    let rules = [rule("BODY", "JSON_PATH", "$.api", 1)];
    let sample = input("https://a.com/", "", body, Some("application/json"));
    assert_eq!(extract_api(&sample, &rules), "login");
    // 二进制 body 不参与提取
    let binary = [0u8, 1, 2, 3];
    let sample = input("https://a.com/", "", &binary, None);
    assert_eq!(extract_api(&sample, &rules), "/");
    // 非 BODY 来源禁用 JSON_PATH（is_valid 拦截）
    let invalid = [rule("URL_PATH", "JSON_PATH", "$.api", 1)];
    let input = input("https://a.com/p", "", b"", None);
    assert_eq!(extract_api(&input, &invalid), "/p");
}

#[test]
fn url_query_source() {
    let rules = [rule("URL_QUERY", "REGEX", r"api=([a-z_]+)", 1)];
    let input = input("https://a.com/x?api=get_user&id=1", "", b"", None);
    assert_eq!(extract_api(&input, &rules), "get_user");
}

#[test]
fn split_url_handles_relative_and_query() {
    assert_eq!(
        split_url("https://a.com:8443/p/q?x=1#f"),
        ("/p/q".to_string(), "x=1".to_string())
    );
    assert_eq!(
        split_url("not a url?y=2"),
        ("not a url".to_string(), "y=2".to_string())
    );
}
