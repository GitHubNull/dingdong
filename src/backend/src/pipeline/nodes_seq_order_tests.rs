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
        "http://a.test/",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

fn seq_batch(bodies: &[&str]) -> SeqBatch {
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

// ---------- sort ----------

#[test]
fn sort_numeric_and_missing_key_last() {
    let node = mk(
        NodeKind::Sort,
        json!({"property": {"source": "jsonPointer", "selector": "n"}, "as": "number"}),
    );
    let mut seq = seq_batch(&[r#"{"n":10}"#, r#"{"n":2}"#, r#"{"x":0}"#, r#"{"n":1}"#]);
    let mut ctx = ExecContext::new();
    let result = sort_seq(&node, &mut seq, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    let bodies: Vec<String> = frames
        .items
        .iter()
        .map(|item| String::from_utf8(item.message.body.clone()).unwrap())
        .collect();
    assert_eq!(
        bodies,
        vec![r#"{"n":1}"#, r#"{"n":2}"#, r#"{"n":10}"#, r#"{"x":0}"#]
    );

    // desc 字符串排序。
    let node = mk(NodeKind::Sort, json!({"order": "desc"}));
    let mut seq = seq_batch(&["a", "c", "b"]);
    let result = sort_seq(&node, &mut seq, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.items[0].message.body, b"c");
}

// ---------- batch ----------

#[test]
fn batch_group_and_collapse() {
    let mut ctx = ExecContext::new();

    // group：每组一帧 JSON 数组（正文按 JSON 值解析）。
    let node = mk(NodeKind::Batch, json!({"size": 2}));
    let mut seq = seq_batch(&["1", "2", "3", "4", "5"]);
    let mut message = request("orig");
    let result = batch_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert_eq!(result.frames_out, 3);
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.items[0].message.body, b"[1,2]");
    assert_eq!(frames.items[2].message.body, b"[5]");
    assert_eq!(
        frames.items[2].vars.get("seq.count").map(String::as_str),
        Some("3")
    );

    // collapseToArray：折叠回 Main 正文 + 变量并集。
    let node = mk(NodeKind::Batch, json!({"mode": "collapseToArray"}));
    let mut seq = seq_batch(&["a", "b"]);
    seq.items[1].vars.insert("k".to_string(), "v".to_string());
    let result = batch_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(message.body, br#"["a","b"]"#);
    assert_eq!(ctx.get("k"), Some("v"));

    // 非法 size。
    let node = mk(NodeKind::Batch, json!({"size": 0}));
    let mut seq = seq_batch(&["a"]);
    assert!(batch_seq(&node, &mut seq, &mut message, &mut ctx).is_err());
}

#[test]
fn batch_accepts_string_size_and_rejects_invalid_strings() {
    let mut ctx = ExecContext::new();
    let mut message = request("orig");

    let node = mk(NodeKind::Batch, json!({"size": "2", "mode": "group"}));
    let mut seq = seq_batch(&["1", "2", "3"]);
    let result = batch_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert_eq!(result.frames_out, 2);
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.items[0].message.body, b"[1,2]");
    assert_eq!(frames.items[1].message.body, b"[3]");

    for bad in ["0", "1001", "abc", "-1"] {
        let node = mk(NodeKind::Batch, json!({"size": bad}));
        let mut seq = seq_batch(&["1"]);
        assert!(batch_seq(&node, &mut seq, &mut message, &mut ctx).is_err());
    }
}
