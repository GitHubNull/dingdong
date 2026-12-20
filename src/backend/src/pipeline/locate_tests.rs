use std::collections::BTreeMap;

use super::super::ports::HookMessage;
use super::*;

fn message(body: &str) -> HookMessage {
    HookMessage::request(
        "POST",
        "http://a.test/login?token=t0",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

fn spec(location: TargetLocation, selector: &str) -> TargetSpec {
    TargetSpec {
        location,
        selector: selector.to_string(),
    }
}

#[test]
fn body_read_write() {
    let mut message = message("hello");
    assert_eq!(
        read_target(&message, &spec(TargetLocation::Body, "")).unwrap(),
        "hello"
    );
    write_target(&mut message, &spec(TargetLocation::Body, ""), "world").unwrap();
    assert_eq!(message.body, b"world");
}

#[test]
fn json_pointer_read_write() {
    let mut message = message(r#"{"data":{"secret":"abc"},"n":1}"#);
    let target = spec(TargetLocation::JsonPointer, "data.secret");
    assert_eq!(read_target(&message, &target).unwrap(), "abc");
    write_target(&mut message, &target, "xyz").unwrap();
    assert_eq!(
        String::from_utf8(message.body).unwrap(),
        r#"{"data":{"secret":"xyz"},"n":1}"#
    );
}

#[test]
fn form_field_roundtrip_with_encoding() {
    let mut message = message("user=alice&data=a%3Db");
    let target = spec(TargetLocation::FormField, "data");
    assert_eq!(read_target(&message, &target).unwrap(), "a=b");
    write_target(&mut message, &target, "x&y").unwrap();
    assert_eq!(
        String::from_utf8(message.body).unwrap(),
        "user=alice&data=x%26y"
    );
}

#[test]
fn form_field_appends_missing() {
    let mut message = message("a=1");
    write_target(&mut message, &spec(TargetLocation::FormField, "b"), "2").unwrap();
    assert_eq!(String::from_utf8(message.body).unwrap(), "a=1&b=2");
}

#[test]
fn header_case_insensitive_and_skip_list() {
    let mut message = HookMessage::request(
        "GET",
        "http://a.test/",
        BTreeMap::from([("X-Key".to_string(), "v1".to_string())]),
        Vec::new(),
    );
    let target = spec(TargetLocation::Header, "x-key");
    assert_eq!(read_target(&message, &target).unwrap(), "v1");
    write_target(&mut message, &target, "v2").unwrap();
    assert_eq!(message.headers.get("X-Key").unwrap(), "v2");
    assert!(write_target(&mut message, &spec(TargetLocation::Header, "Host"), "evil").is_err());
    assert!(write_target(
        &mut message,
        &spec(TargetLocation::Header, "content-length"),
        "1"
    )
    .is_err());
}

#[test]
fn url_query_read_write() {
    let mut message = message("");
    assert_eq!(
        read_target(&message, &spec(TargetLocation::UrlQuery, "token")).unwrap(),
        "t0"
    );
    write_target(&mut message, &spec(TargetLocation::UrlQuery, "token"), "t1").unwrap();
    assert_eq!(message.url, "http://a.test/login?token=t1");
}

#[test]
fn url_query_ignores_fragment() {
    // 读：末参数值不带 fragment；写：fragment 保留且查询串落在其之前。
    let mut message = HookMessage::request(
        "GET",
        "http://a.test/p?a=1&token=t0#frag=9",
        BTreeMap::new(),
        Vec::new(),
    );
    let target = spec(TargetLocation::UrlQuery, "token");
    assert_eq!(read_target(&message, &target).unwrap(), "t0");
    write_target(&mut message, &target, "t1").unwrap();
    assert_eq!(message.url, "http://a.test/p?a=1&token=t1#frag=9");

    let mut bare = HookMessage::request("GET", "http://a.test/p#frag", BTreeMap::new(), Vec::new());
    write_target(&mut bare, &spec(TargetLocation::UrlQuery, "k"), "v").unwrap();
    assert_eq!(bare.url, "http://a.test/p?k=v#frag");
}

#[test]
fn spec_requires_selector_for_field_locations() {
    let mut params = serde_json::Map::new();
    params.insert(
        "target".to_string(),
        serde_json::json!({"location": "jsonPointer"}),
    );
    assert!(TargetSpec::from_params(&params).is_err());
    params.insert(
        "target".to_string(),
        serde_json::json!({"location": "header", "selector": "X-K"}),
    );
    assert!(TargetSpec::from_params(&params).is_ok());
}
