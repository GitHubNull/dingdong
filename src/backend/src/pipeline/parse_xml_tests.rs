use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Xml,
        name: "测试".to_string(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

fn request(body: &str) -> HookMessage {
    HookMessage::request(
        "POST",
        "http://a.test/",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

#[test]
fn xml_to_json_convention() {
    let node = mk(json!({"action": "toJson"}));
    let mut message =
        request(r#"<user id="7"><name>叮咚</name><tag>a</tag><tag>b</tag><note>hi</note></user>"#);
    let mut ctx = ExecContext::new();
    assert!(xml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value["user"]["@id"], "7");
    assert_eq!(value["user"]["name"], "叮咚");
    assert_eq!(value["user"]["tag"], serde_json::json!(["a", "b"]));
}

#[test]
fn xml_mixed_content_text_key() {
    let node = mk(json!({"action": "toJson"}));
    let mut message = request(r#"<p>hello <b>world</b> !</p>"#);
    let mut ctx = ExecContext::new();
    xml_main(&node, &mut message, &mut ctx).unwrap();
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value["p"]["b"], "world");
    assert_eq!(value["p"]["#text"], "hello  !");
}

#[test]
fn xml_from_json_roundtrip() {
    let node = mk(json!({"action": "fromJson"}));
    let mut message = request(r#"{"user":{"@id":"7","name":"叮咚","tag":["a","b"],"empty":null}}"#);
    let mut ctx = ExecContext::new();
    assert!(xml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let xml = String::from_utf8(message.body.clone()).unwrap();
    assert!(xml.contains(r#"<user id="7">"#));
    assert!(xml.contains("<name>叮咚</name>"));
    assert!(xml.contains("<tag>a</tag><tag>b</tag>"));
    assert!(xml.contains("<empty/>"));

    // 往返一致。
    let node = mk(json!({"action": "toJson"}));
    assert!(xml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value["user"]["@id"], "7");
    assert_eq!(value["user"]["tag"], serde_json::json!(["a", "b"]));

    // 多根键报错。
    let node = mk(json!({"action": "fromJson"}));
    let mut message = request(r#"{"a":1,"b":2}"#);
    assert!(xml_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn xml_validate_and_bad_input() {
    let node = mk(json!({"action": "validate"}));
    let mut message = request("<a><b/></a>");
    let mut ctx = ExecContext::new();
    assert!(!xml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let mut bad = request("<a><b></a>");
    assert!(xml_main(&node, &mut bad, &mut ctx).is_err());
    let _ = BTreeMap::<String, String>::new();
}
