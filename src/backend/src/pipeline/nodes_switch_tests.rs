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
        "http://a.test/api",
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

// ---------- switch ----------

#[test]
fn switch_routes_main_to_matched_rule_port() {
    let node = mk(
        NodeKind::Switch,
        json!({"property": {"source": "body"}, "rules": [
            {"op": "contains", "value": "error"},
            {"op": "always"}
        ]}),
    );
    let mut message = request("all error here");
    let mut ctx = ExecContext::new();
    let result = switch_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0, 1]); // 未开 stopAfterFirst：两条都命中

    let node = mk(
        NodeKind::Switch,
        json!({"property": {"source": "body"}, "stopAfterFirst": true, "rules": [
            {"op": "contains", "value": "error"},
            {"op": "always"}
        ]}),
    );
    let result = switch_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);
}

#[test]
fn switch_otherwise_and_no_match_drop() {
    // otherwise 端口 = rules.len。
    let node = mk(
        NodeKind::Switch,
        json!({"property": {"source": "body"}, "otherwise": true, "rules": [{"op": "eq", "value": "x"}]}),
    );
    let mut message = request("y");
    let mut ctx = ExecContext::new();
    let result = switch_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![1]);

    // 无 otherwise 且无命中 → 不激活下游。
    let node = mk(
        NodeKind::Switch,
        json!({"property": {"source": "body"}, "rules": [{"op": "eq", "value": "x"}]}),
    );
    let result = switch_main(&node, &mut message, &mut ctx).unwrap();
    assert!(result.main_ports.is_empty());
    assert_eq!(result.dropped, 1);
}

#[test]
fn switch_seq_buckets_frames_by_port() {
    let node = mk(
        NodeKind::Switch,
        json!({"property": {"source": "body"}, "otherwise": true, "rules": [{"op": "contains", "value": "err"}]}),
    );
    let mut seq = batch(&["err-1", "ok", "err-2"]);
    let mut ctx = ExecContext::new();
    let result = switch_seq(&node, &mut seq, &mut ctx).unwrap();
    assert_eq!(result.frames_in, 3);
    assert_eq!(result.frames_out, 3);
    assert_eq!(result.seq_ports.len(), 2);
    assert_eq!(result.seq_ports[0].0, 0);
    assert_eq!(result.seq_ports[0].1.frames(), 2);
    assert_eq!(result.seq_ports[1].0, 1);
    assert_eq!(result.seq_ports[1].1.frames(), 1);
}

#[test]
fn switch_rejects_empty_rules() {
    let node = mk(NodeKind::Switch, json!({"rules": []}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(switch_main(&node, &mut message, &mut ctx).is_err());
}

// ---------- filter ----------

#[test]
fn filter_condition_pass_and_drop() {
    let node = mk(
        NodeKind::Filter,
        json!({"mode": "condition", "property": {"source": "body"}, "rule": {"op": "contains", "value": "keep"}}),
    );
    let mut ctx = ExecContext::new();
    let mut message = request("please keep me");
    let result = filter_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);
    let mut message = request("throw me");
    let result = filter_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![1]);
}

#[test]
fn filter_seq_condition_and_dedupe() {
    let node = mk(
        NodeKind::Filter,
        json!({"mode": "condition", "property": {"source": "body"}, "rule": {"op": "notContains", "value": "bad"}}),
    );
    let mut seq = batch(&["good", "bad-1", "fine"]);
    let mut ctx = ExecContext::new();
    let result = filter_seq(&node, &mut seq, &mut ctx).unwrap();
    assert_eq!(result.dropped, 1);
    assert_eq!(result.seq_ports[0].0, 0);
    assert_eq!(result.seq_ports[0].1.frames(), 2);
    assert_eq!(result.seq_ports[1].0, 1);
    assert_eq!(result.seq_ports[1].1.frames(), 1);

    // dedupe：按 body 去重，保留首次出现。
    let node = mk(NodeKind::Filter, json!({"mode": "dedupe"}));
    let mut seq = batch(&["a", "b", "a", "a", "c"]);
    let result = filter_seq(&node, &mut seq, &mut ctx).unwrap();
    assert_eq!(result.dropped, 2);
    assert_eq!(result.seq_ports[0].1.frames(), 3);
    assert_eq!(result.seq_ports[1].1.frames(), 2);

    // dedupe Main：单帧必通过。
    let mut message = request("anything");
    let result = filter_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);
}

#[test]
fn filter_dedupe_key_property() {
    let node = mk(
        NodeKind::Filter,
        json!({"mode": "dedupe", "property": {"source": "jsonPointer", "selector": "id"}}),
    );
    let mut seq = batch(&[r#"{"id":1}"#, r#"{"id":2}"#, r#"{"id":1}"#]);
    let mut ctx = ExecContext::new();
    let result = filter_seq(&node, &mut seq, &mut ctx).unwrap();
    assert_eq!(result.seq_ports[0].1.frames(), 2);
    assert_eq!(result.seq_ports[1].1.frames(), 1);
}
