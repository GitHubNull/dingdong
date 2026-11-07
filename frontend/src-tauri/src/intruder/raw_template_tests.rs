//! `raw_template` 解析与执行 JSON 测试。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::raw_template;

#[test]
fn parses_lf_template() {
    let template =
        "POST http://example.com/a?x=1 HTTP/1.1\nHost: example.com\nX-Test: v\n\nhello\nworld";
    let parsed = raw_template::parse(template).unwrap();
    assert_eq!(parsed.method, "POST");
    assert_eq!(parsed.url, "http://example.com/a?x=1");
    assert_eq!(
        parsed.headers.get("Host").map(String::as_str),
        Some("example.com")
    );
    assert_eq!(parsed.headers.get("X-Test").map(String::as_str), Some("v"));
    assert_eq!(parsed.body, b"hello\nworld");
}

#[test]
fn parses_crlf_template() {
    let template = "GET http://example.com/\r\nHost: example.com\r\nX-Test: v\r\n\r\nbody\r\n";
    let parsed = raw_template::parse(template).unwrap();
    assert_eq!(parsed.url, "http://example.com/");
    assert_eq!(
        parsed.headers.get("Host").map(String::as_str),
        Some("example.com")
    );
    assert_eq!(parsed.headers.get("X-Test").map(String::as_str), Some("v"));
    assert_eq!(parsed.body, b"body\r\n");
}

#[test]
fn parses_without_http_version_and_empty_body() {
    let parsed = raw_template::parse("GET http://example.com/\n\n").unwrap();
    assert_eq!(parsed.method, "GET");
    assert_eq!(parsed.url, "http://example.com/");
    assert!(parsed.body.is_empty());
}

#[test]
fn rejects_relative_url() {
    let error = raw_template::parse("GET /relative HTTP/1.1\n\n").unwrap_err();
    assert!(error.contains("URL"), "{error}");
}

#[test]
fn rejects_invalid_method() {
    let error = raw_template::parse("GE(T http://example.com/\n\n").unwrap_err();
    assert!(error.contains("请求方法"), "{error}");
}

#[test]
fn rejects_duplicate_headers_case_insensitive() {
    let error = raw_template::parse("GET http://example.com/\nHost: a\nhost: b\n\n").unwrap_err();
    assert!(error.contains("重复请求头"), "{error}");
}

#[test]
fn rejects_folded_header() {
    let error = raw_template::parse("GET http://example.com/\nX-Test: a\n  b\n\n").unwrap_err();
    assert!(error.contains("折行"), "{error}");
}

#[test]
fn rejects_header_without_colon() {
    let error = raw_template::parse("GET http://example.com/\nBroken\n\n").unwrap_err();
    assert!(error.contains("冒号"), "{error}");
}

#[test]
fn keeps_blank_lines_in_body() {
    let parsed = raw_template::parse("POST http://example.com/\n\nline1\n\nline2").unwrap();
    assert_eq!(parsed.body, b"line1\n\nline2");
}

#[test]
fn parses_utf8_header_value_and_body() {
    let parsed = raw_template::parse("POST http://example.com/\nX-Test: 值\n\n中文正文").unwrap();
    assert_eq!(parsed.headers.get("X-Test").map(String::as_str), Some("值"));
    assert_eq!(parsed.body, "中文正文".as_bytes());
}

#[test]
fn execution_json_injects_connection_close() {
    let parsed = raw_template::parse("GET http://example.com/\nHost: x\n\n").unwrap();
    let value = raw_template::to_execution_json(&parsed, true);
    assert_eq!(
        value
            .get("headers")
            .and_then(|headers| headers.get("Connection"))
            .and_then(|value| value.as_str()),
        Some("close")
    );
    let body = STANDARD
        .decode(
            value
                .get("body_base64")
                .and_then(|value| value.as_str())
                .unwrap(),
        )
        .unwrap();
    assert!(body.is_empty());
}

#[test]
fn rejects_empty_template() {
    assert!(raw_template::parse("").is_err());
}

#[test]
fn rejects_extra_request_line_tokens() {
    let error = raw_template::parse("GET http://example.com/ HTTP/1.1 extra\n\n").unwrap_err();
    assert!(error.contains("字段过多"), "{error}");
}
