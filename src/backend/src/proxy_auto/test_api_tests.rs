use super::super::config::{HttpRuleItem, MatchReplaceType, WsDirection};
use super::*;
use base64::Engine;

fn b64(text: &str) -> String {
    base64::engine::general_purpose::STANDARD.encode(text.as_bytes())
}

fn decode_b64(encoded: &str) -> String {
    String::from_utf8(
        base64::engine::general_purpose::STANDARD
            .decode(encoded)
            .unwrap(),
    )
    .unwrap()
}

fn http_rule(
    item: HttpRuleItem,
    match_type: MatchReplaceType,
    match_expr: &str,
    replace: &str,
) -> TestRule {
    TestRule::Http(crate::proxy_auto::config::HttpMatchReplaceRule {
        id: String::new(),
        enabled: true,
        item,
        name: String::new(),
        match_expression: match_expr.to_string(),
        replace_expression: replace.to_string(),
        match_type,
        comment: String::new(),
    })
}

fn ws_rule(direction: WsDirection, match_expr: &str, replace: &str) -> TestRule {
    TestRule::Ws(crate::proxy_auto::config::WsMatchReplaceRule {
        id: String::new(),
        enabled: true,
        direction,
        match_expression: match_expr.to_string(),
        replace_expression: replace.to_string(),
        match_type: MatchReplaceType::Literal,
        comment: String::new(),
    })
}

fn input(kind: TestRuleKind, rule: TestRule, sample: &str) -> TestRuleInput {
    TestRuleInput {
        kind,
        rule: serde_json::to_value(rule).expect("serialize rule"),
        sample_base64: b64(sample),
        url: "http://example.com/".to_string(),
        in_scope: true,
        client_to_server: true,
    }
}

#[test]
fn http_request_header_test() {
    let sample = "GET / HTTP/1.1\r\nHost: example.com\r\nUser-Agent: OldAgent\r\n\r\n";
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestHeader,
            MatchReplaceType::Regex,
            "^User-Agent:.*$",
            "User-Agent: NewAgent",
        ),
        sample,
    ));
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    // 序列化头名小写，值保持规则替换结果
    assert!(result.contains("user-agent: NewAgent"), "result: {result}");
    assert!(result.contains("host: example.com"), "result: {result}");
}

#[test]
fn http_request_body_test() {
    let sample =
        "POST /update HTTP/1.1\r\nHost: example.com\r\nContent-Length: 11\r\n\r\nhello world";
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "hello",
            "goodbye",
        ),
        sample,
    ));
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    assert!(result.contains("goodbye world"), "result: {result}");
}

#[test]
fn http_response_body_test() {
    let sample = "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<title>old</title>";
    let output = run_test(input(
        TestRuleKind::HttpResponse,
        http_rule(
            HttpRuleItem::ResponseBody,
            MatchReplaceType::Literal,
            "old",
            "new",
        ),
        sample,
    ));
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    assert!(result.contains("<title>new</title>"), "result: {result}");
}

#[test]
fn http_request_unmodified_when_no_match() {
    let sample = "GET / HTTP/1.1\r\nHost: example.com\r\n\r\n";
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "zzz",
            "yyy",
        ),
        sample,
    ));
    assert!(!output.changed);
    let result = decode_b64(&output.result_base64);
    // 序列化时头名规范为小写，内容不变
    assert!(result.contains("GET / HTTP/1.1"), "result: {result}");
    assert!(result.contains("host: example.com"), "result: {result}");
}

#[test]
fn ws_test_with_direction_match() {
    let output = run_test(input(
        TestRuleKind::Ws,
        ws_rule(WsDirection::ClientToServer, "ping", "pong"),
        "ping",
    ));
    assert!(output.changed);
    assert_eq!(decode_b64(&output.result_base64), "pong");
}

#[test]
fn ws_test_direction_mismatch_returns_unchanged() {
    let output = run_test(input(
        TestRuleKind::Ws,
        ws_rule(WsDirection::ServerToClient, "ping", "pong"),
        "ping",
    ));
    assert!(!output.changed);
    assert_eq!(decode_b64(&output.result_base64), "ping");
}

#[test]
fn bad_base64_returns_error() {
    let mut bad = input(TestRuleKind::Ws, ws_rule(WsDirection::Both, "a", "b"), "a");
    bad.sample_base64 = "!!!not-base64!!!".to_string();
    let output = run_test(bad);
    assert!(!output.changed);
    assert!(output.error.is_some());
}

#[test]
fn invalid_http_sample_returns_error() {
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "a",
            "b",
        ),
        "",
    ));
    assert!(output.error.is_some());
}

#[test]
fn ws_kind_parses_http_shaped_rule_without_error() {
    // kind 分派后 HTTP 形 JSON 会按 WS 规则解析（字段全缺省），不再报类型不匹配。
    let output = run_test(input(
        TestRuleKind::Ws,
        http_rule(
            HttpRuleItem::RequestBody,
            MatchReplaceType::Literal,
            "a",
            "b",
        ),
        "ping",
    ));
    assert!(!output.changed);
    assert!(output.error.is_none());
}

#[test]
fn malformed_rule_json_returns_error() {
    let mut bad = input(TestRuleKind::Ws, ws_rule(WsDirection::Both, "a", "b"), "a");
    bad.rule = serde_json::json!({ "matchType": 42 });
    let output = run_test(bad);
    assert!(!output.changed);
    assert!(output.error.is_some());
}

#[test]
fn first_line_test_rewrites_target() {
    let sample = "GET /old HTTP/1.1\r\nHost: example.com\r\n\r\n";
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestFirstLine,
            MatchReplaceType::Regex,
            "/old",
            "/new",
        ),
        sample,
    ));
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    assert!(result.starts_with("GET /new HTTP/1.1"), "result: {result}");
}

#[test]
fn origin_form_without_url_parses_as_relative_uri() {
    // URL 可缺省：origin-form 样本 + 空 URL 必须能试算（回归：空 URL 曾导致整体解析失败）。
    let sample = "GET / HTTP/1.1\r\nHost: example.com\r\nUser-Agent: OldAgent\r\n\r\n";
    let mut case = input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestHeader,
            MatchReplaceType::Regex,
            "^User-Agent:.*$",
            "User-Agent: NewAgent",
        ),
        sample,
    );
    case.url = String::new();
    let output = run_test(case);
    assert!(output.error.is_none(), "error: {:?}", output.error);
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    assert!(result.contains("user-agent: NewAgent"), "result: {result}");
}

#[test]
fn param_test_rewrites_query() {
    let sample = "GET /?debug=1 HTTP/1.1\r\nHost: example.com\r\n\r\n";
    let output = run_test(input(
        TestRuleKind::HttpRequest,
        http_rule(
            HttpRuleItem::RequestParamName,
            MatchReplaceType::Literal,
            "debug",
            "prod",
        ),
        sample,
    ));
    assert!(output.changed);
    let result = decode_b64(&output.result_base64);
    assert!(result.starts_with("GET /?prod=1"), "result: {result}");
}
