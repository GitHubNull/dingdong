use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Csv,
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
fn csv_parse_with_and_without_header() {
    let mut ctx = ExecContext::new();
    let node = mk(json!({"action": "parse", "hasHeader": true}));
    let mut message = request("name,age\n叮咚,3\n小明,5\n");
    assert!(csv_main(&node, &mut message, &mut ctx).unwrap().changed);
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value[0]["name"], "叮咚");
    assert_eq!(value[1]["age"], "5");

    let node = mk(json!({"action": "parse"}));
    let mut message = request("a,1\nb,2\n");
    csv_main(&node, &mut message, &mut ctx).unwrap();
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value[0], serde_json::json!(["a", "1"]));
}

#[test]
fn csv_stringify_sorted_headers() {
    let node = mk(json!({"action": "stringify", "hasHeader": true}));
    let mut message = request(r#"[{"b":"1","a":"2"},{"b":"3"}]"#);
    let mut ctx = ExecContext::new();
    assert!(csv_main(&node, &mut message, &mut ctx).unwrap().changed);
    let text = String::from_utf8(message.body).unwrap();
    let lines: Vec<&str> = text.lines().collect();
    assert_eq!(lines[0], "a,b");
    assert_eq!(lines[1], "2,1");
    assert_eq!(lines[2], ",3");
}

#[test]
fn csv_many_and_delimiter() {
    let node = mk(json!({"action": "parse", "hasHeader": true, "many": true, "delimiter": ";"}));
    let mut message = request("k;v\na;1\nb;2\n");
    let mut ctx = ExecContext::new();
    let result = csv_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 2);
    assert_eq!(frames.items[0].message.body, br#"{"k":"a","v":"1"}"#);
    let _ = BTreeMap::<String, String>::new();
}
