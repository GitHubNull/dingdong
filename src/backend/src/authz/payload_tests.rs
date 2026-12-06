//! ID 载荷替换测试：四种位置与追加语义。

use serde_json::json;

use super::payload::{apply_id_payload, PayloadLocation};

#[test]
fn query_replace_existing_and_append() {
    let mut request = json!({
        "method": "GET",
        "url": "https://example.com/api?id=100&x=1",
        "headers": {},
    });
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Query,
        "id",
        "200"
    ));
    assert_eq!(
        request["url"].as_str().unwrap(),
        "https://example.com/api?id=200&x=1"
    );
    // 不存在的参数追加
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Query,
        "uid",
        "9"
    ));
    assert!(request["url"].as_str().unwrap().contains("uid=9"));
}

#[test]
fn header_replace_case_insensitive() {
    let mut request = json!({
        "method": "GET",
        "url": "https://example.com/",
        "headers": {"Authorization": "Bearer a"},
    });
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Header,
        "authorization",
        "Bearer b"
    ));
    assert_eq!(
        request["headers"]["Authorization"].as_str().unwrap(),
        "Bearer b"
    );
}

#[test]
fn header_string_form_preserved() {
    let mut request = json!({
        "method": "GET",
        "url": "https://example.com/",
        "headers": "{\"Authorization\":\"Bearer a\"}",
    });
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Header,
        "Authorization",
        "Bearer b"
    ));
    assert!(request["headers"].is_string());
    let parsed: serde_json::Value =
        serde_json::from_str(request["headers"].as_str().unwrap()).unwrap();
    assert_eq!(parsed["Authorization"].as_str().unwrap(), "Bearer b");
}

#[test]
fn json_body_set_value() {
    let mut request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {"Content-Type": "application/json"},
        "body": "{\"user\":{\"id\":100}}",
    });
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::JsonBody,
        "user.id",
        "200"
    ));
    assert!(request["body"].as_str().unwrap().contains("\"id\":\"200\""));
}

#[test]
fn form_replace_and_append() {
    let mut request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {"Content-Type": "application/x-www-form-urlencoded"},
        "body": "id=100&x=1",
    });
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Form,
        "id",
        "200"
    ));
    assert!(request["body"].as_str().unwrap().contains("id=200"));
    assert!(apply_id_payload(
        &mut request,
        PayloadLocation::Form,
        "uid",
        "9"
    ));
    assert!(request["body"].as_str().unwrap().contains("uid=9"));
}

#[test]
fn json_body_invalid_returns_false() {
    let mut request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {},
        "body": "not json",
    });
    assert!(!apply_id_payload(
        &mut request,
        PayloadLocation::JsonBody,
        "id",
        "1"
    ));
}
