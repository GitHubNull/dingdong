use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::engine_types::{SeqBatch, SeqItem};
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(kind: NodeKind, params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind,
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
        "http://a.test/?token=t1",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

fn batch(bodies: &[&str]) -> SeqBatch {
    SeqBatch {
        items: bodies
            .iter()
            .map(|body| SeqItem {
                message: request(body),
                vars: BTreeMap::new(),
            })
            .collect(),
    }
}

// ---------- change ----------

#[test]
fn change_set_var_and_json_typed_write() {
    let node = mk(
        NodeKind::Change,
        json!({"rules": [
            {"op": "set", "to": {"var": "greeting"}, "value": "hello"},
            {"op": "set", "to": {"location": "jsonPointer", "selector": "data.n"}, "value": "42", "valueType": "json"}
        ]}),
    );
    let mut message = request(r#"{"data":{}}"#);
    let mut ctx = ExecContext::new();
    let result = change_main(&node, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert_eq!(ctx.get("greeting"), Some("hello"));
    let body = String::from_utf8(message.body).unwrap();
    assert_eq!(body, r#"{"data":{"n":42}}"#);
}

#[test]
fn change_delete_header_and_var() {
    let node = mk(
        NodeKind::Change,
        json!({"rules": [
            {"op": "delete", "to": {"location": "header", "selector": "X-Gone"}},
            {"op": "delete", "to": {"var": "tmp"}}
        ]}),
    );
    let mut message = request("x");
    message
        .headers
        .insert("X-Gone".to_string(), "1".to_string());
    let mut ctx = ExecContext::new();
    ctx.set("tmp", "v");
    let result = change_main(&node, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert!(!message.headers.contains_key("X-Gone"));
    assert!(ctx.get("tmp").is_none());
}

#[test]
fn change_move_query_param_to_header() {
    let node = mk(
        NodeKind::Change,
        json!({"rules": [
            {"op": "move", "from": {"source": "urlQuery", "selector": "token"}, "to": {"location": "header", "selector": "X-Token"}}
        ]}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = change_main(&node, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert_eq!(
        message.headers.get("X-Token").map(String::as_str),
        Some("t1")
    );
    assert!(!message.url.contains("token="));
}

#[test]
fn change_move_missing_source_fails() {
    let node = mk(
        NodeKind::Change,
        json!({"rules": [{"op": "move", "from": {"source": "header", "selector": "X-None"}, "to": {"var": "x"}}]}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(change_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn change_rules_cap_and_bad_json() {
    let rules: Vec<serde_json::Value> = (0..11)
        .map(|_| json!({"op": "set", "to": {"var": "x"}, "value": "1"}))
        .collect();
    let node = mk(NodeKind::Change, json!({"rules": rules}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(change_main(&node, &mut message, &mut ctx).is_err());

    let node = mk(
        NodeKind::Change,
        json!({"rules": [{"op": "set", "to": {"var": "x"}, "value": "{bad", "valueType": "json"}]}),
    );
    assert!(change_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn change_seq_applies_per_frame() {
    let node = mk(
        NodeKind::Change,
        json!({"rules": [{"op": "set", "to": {"location": "body"}, "value": "f-{{seq.index}}"}]}),
    );
    let mut batch = batch(&["a", "b"]);
    batch.items[0]
        .vars
        .insert("seq.index".to_string(), "0".to_string());
    batch.items[1]
        .vars
        .insert("seq.index".to_string(), "1".to_string());
    let mut ctx = ExecContext::new();
    let result = change_seq(&node, &mut batch, &mut ctx).unwrap();
    assert_eq!(result.frames_out, 2);
    let (_, out) = &result.seq_ports[0];
    assert_eq!(out.items[0].message.body, b"f-0");
    assert_eq!(out.items[1].message.body, b"f-1");
}
