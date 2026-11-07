//! raw 位置 splice 测试（任意模板字节 → 执行 JSON）。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::Value;

use crate::dto::IntruderPosition;

use super::variant_apply;

fn raw(start: usize, end: usize) -> IntruderPosition {
    IntruderPosition {
        field: "raw".to_string(),
        start,
        end,
    }
}

fn apply(template: &str, positions: Vec<IntruderPosition>, value: &str) -> Result<Value, String> {
    let variant = vec![(0usize, value.to_string())];
    variant_apply::apply_variant_raw(template, &positions, &variant)
}

fn header<'a>(value: &'a Value, name: &str) -> Option<&'a str> {
    value
        .get("headers")
        .and_then(|headers| headers.get(name))
        .and_then(Value::as_str)
}

#[test]
fn replaces_url_substring() {
    let template = "GET http://example.com/?a=1&b=2\nHost: example.com\n\n";
    let start = template.find("?a=").unwrap() + 3;
    let value = apply(template, vec![raw(start, start + 1)], "9").unwrap();
    assert_eq!(
        value.get("url").and_then(Value::as_str),
        Some("http://example.com/?a=9&b=2")
    );
}

#[test]
fn replaces_header_name() {
    let template = "GET http://example.com/\nUser-Agent: Dingdong\n\n";
    let start = template.find("User-Agent").unwrap();
    let value = apply(
        template,
        vec![raw(start, start + "User-Agent".len())],
        "X-Test",
    )
    .unwrap();
    assert_eq!(header(&value, "X-Test"), Some("Dingdong"));
    assert_eq!(header(&value, "User-Agent"), None);
}

#[test]
fn replaces_header_value() {
    let template = "GET http://example.com/\nX-Test: abc\n\n";
    let start = template.find("abc").unwrap();
    let value = apply(template, vec![raw(start, start + 3)], "xyz").unwrap();
    assert_eq!(header(&value, "X-Test"), Some("xyz"));
}

#[test]
fn replaces_body_bytes() {
    let template = "POST http://example.com/\n\nuser=alice";
    let start = template.find("alice").unwrap();
    let value = apply(template, vec![raw(start, start + 5)], "bob").unwrap();
    let body = STANDARD
        .decode(value.get("body_base64").and_then(Value::as_str).unwrap())
        .unwrap();
    assert_eq!(body, b"user=bob");
}

#[test]
fn applies_multiple_edits_from_back_to_front() {
    let template = "GET http://example.com/?a=1\nX-Test: old\n\nbody";
    let a = template.find("?a=").unwrap() + 3;
    let old = template.find("old").unwrap();
    let body = template.find("body").unwrap();
    let positions = vec![raw(a, a + 1), raw(old, old + 3), raw(body, body + 4)];
    let variant = vec![
        (0usize, "9".to_string()),
        (1usize, "new".to_string()),
        (2usize, "BODY".to_string()),
    ];
    let value = variant_apply::apply_variant_raw(template, &positions, &variant).unwrap();
    assert_eq!(
        value.get("url").and_then(Value::as_str),
        Some("http://example.com/?a=9")
    );
    assert_eq!(header(&value, "X-Test"), Some("new"));
    let body = STANDARD
        .decode(value.get("body_base64").and_then(Value::as_str).unwrap())
        .unwrap();
    assert_eq!(body, b"BODY");
}

#[test]
fn handles_utf8_body_offsets() {
    let template = "POST http://example.com/\n\n值";
    let start = template.find("值").unwrap();
    let value = apply(template, vec![raw(start, start + "值".len())], "新值").unwrap();
    let body = STANDARD
        .decode(value.get("body_base64").and_then(Value::as_str).unwrap())
        .unwrap();
    assert_eq!(body, "新值".as_bytes());
}

#[test]
fn allows_empty_position_insertion() {
    let template = "GET http://example.com/\nHost: example.com\n\n";
    let insert_at = template.find('\n').unwrap();
    let value = apply(template, vec![raw(insert_at, insert_at)], "/x").unwrap();
    assert_eq!(
        value.get("url").and_then(Value::as_str),
        Some("http://example.com//x")
    );
}

#[test]
fn rejects_out_of_bounds_position() {
    let template = "GET http://example.com/\n\n";
    let error = apply(template, vec![raw(0, template.len() + 1)], "x").unwrap_err();
    assert!(error.contains("位置偏移"), "{error}");
}

#[test]
fn rejects_non_raw_position() {
    let template = "GET http://example.com/\n\n";
    let positions = vec![IntruderPosition {
        field: "url".to_string(),
        start: 0,
        end: 1,
    }];
    let error = apply(template, positions, "x").unwrap_err();
    assert!(error.contains("raw"), "{error}");
}

#[test]
fn reports_parse_error_when_payload_breaks_request() {
    let template = "GET http://example.com/\nHost: x\n\n";
    let start = template.find("http").unwrap();
    let end = template.find('\n').unwrap();
    let error = apply(template, vec![raw(start, end)], "").unwrap_err();
    assert!(error.contains("模板解析失败"), "{error}");
}
