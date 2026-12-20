use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Yaml,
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
fn yaml_to_json_and_back() {
    let mut ctx = ExecContext::new();
    let node = mk(json!({"action": "toJson"}));
    let mut message = request("name: 叮咚\nitems:\n  - 1\n  - 2\n");
    assert!(yaml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let value: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(value["name"], "叮咚");
    assert_eq!(value["items"], serde_json::json!([1, 2]));

    let node = mk(json!({"action": "fromYaml"}));
    let mut message = request(r#"{"name":"叮咚","items":[1,2]}"#);
    assert!(yaml_main(&node, &mut message, &mut ctx).unwrap().changed);
    let yaml = String::from_utf8(message.body).unwrap();
    assert!(yaml.contains("name: 叮咚"));
    assert!(yaml.contains("- 1"));

    let node = mk(json!({"action": "validate"}));
    let mut message = request("a: [1, 2");
    assert!(yaml_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn yaml_many_multi_document() {
    let node = mk(json!({"many": true}));
    let mut message = request("a: 1\n---\nb: 2\n");
    let mut ctx = ExecContext::new();
    let result = yaml_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 2);
    assert_eq!(frames.items[0].message.body, br#"{"a":1}"#);
    assert_eq!(frames.items[1].message.body, br#"{"b":2}"#);
    let _ = BTreeMap::<String, String>::new();
}
