//! 权限测试会话应用测试：空值=移除语义（对标 FieldReplacementEngine）。

use serde_json::json;

use super::apply::apply_for_authz;
use crate::session::{SessionField, SessionLocation, UserSession};

fn session_with(fields: Vec<SessionField>) -> UserSession {
    UserSession {
        id: "s1".to_string(),
        name: "测试角色".to_string(),
        fields,
        ..Default::default()
    }
}

fn field(location: SessionLocation, name: &str, path: &str, value: &str) -> SessionField {
    SessionField {
        name: name.to_string(),
        value: value.to_string(),
        location,
        path: path.to_string(),
    }
}

#[test]
fn non_empty_header_replaces() {
    let session = session_with(vec![field(
        SessionLocation::Header,
        "Authorization",
        "",
        "Bearer role-b",
    )]);
    let request = json!({
        "method": "GET",
        "url": "https://example.com/",
        "headers": {"Authorization": "Bearer role-a"},
        "body": "",
    });
    let applied = apply_for_authz(&session, &request).unwrap();
    let headers = applied.request["headers"].clone();
    assert!(headers.to_string().contains("Bearer role-b"));
}

#[test]
fn empty_header_value_removes() {
    let session = session_with(vec![field(
        SessionLocation::Header,
        "Authorization",
        "",
        "",
    )]);
    let request = json!({
        "method": "GET",
        "url": "https://example.com/",
        "headers": {"Authorization": "Bearer role-a", "X-Other": "keep"},
        "body": "",
    });
    let applied = apply_for_authz(&session, &request).unwrap();
    let headers = applied.request["headers"].to_string();
    assert!(!headers.contains("Authorization"));
    assert!(headers.contains("keep"));
}

#[test]
fn empty_json_value_removes_property() {
    let session = session_with(vec![field(SessionLocation::BodyJson, "", "token", "")]);
    let request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {"Content-Type": "application/json"},
        "body": "{\"token\":\"abc\",\"x\":1}",
    });
    let applied = apply_for_authz(&session, &request).unwrap();
    let body = applied.request["body"].as_str().unwrap();
    assert!(!body.contains("token"));
    assert!(body.contains("\"x\":1"));
}

#[test]
fn empty_form_value_removes_pair() {
    let session = session_with(vec![field(
        SessionLocation::BodyUrlencoded,
        "token",
        "",
        "",
    )]);
    let request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {"Content-Type": "application/x-www-form-urlencoded"},
        "body": "token=abc&x=1",
    });
    let applied = apply_for_authz(&session, &request).unwrap();
    let body = applied.request["body"].as_str().unwrap();
    assert!(!body.contains("token"));
    assert!(body.contains("x=1"));
}

#[test]
fn content_type_mismatch_skips_json_removal() {
    let session = session_with(vec![field(SessionLocation::BodyJson, "", "token", "")]);
    let request = json!({
        "method": "POST",
        "url": "https://example.com/",
        "headers": {"Content-Type": "text/plain"},
        "body": "token=abc",
    });
    let applied = apply_for_authz(&session, &request).unwrap();
    assert_eq!(applied.request["body"].as_str().unwrap(), "token=abc");
}
