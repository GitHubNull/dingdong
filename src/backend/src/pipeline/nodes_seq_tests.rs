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

// ---------- split ----------

#[test]
fn split_array_lines_and_chunks() {
    let mut ctx = ExecContext::new();

    let node = mk(NodeKind::Split, json!({"mode": "array"}));
    let mut message = request(r#"["a",1,true]"#);
    let result = split_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[0].message.body, br#""a""#);
    assert_eq!(frames.items[1].message.body, b"1");
    assert_eq!(
        frames.items[2].vars.get("seq.count").map(String::as_str),
        Some("3")
    );

    let node = mk(NodeKind::Split, json!({"mode": "lines"}));
    let mut message = request("l1\nl2\r\nl3\n");
    let result = split_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[1].message.body, b"l2");

    let node = mk(NodeKind::Split, json!({"mode": "chunks", "chunkSize": 2}));
    let mut message = request("abcde");
    let result = split_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[2].message.body, b"e");

    // maxItems 超限报错。
    let node = mk(NodeKind::Split, json!({"mode": "lines", "maxItems": 2}));
    let mut message = request("a\nb\nc");
    assert!(split_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn split_accepts_string_chunk_size_and_max_items() {
    let mut ctx = ExecContext::new();
    let node = mk(NodeKind::Split, json!({"mode": "chunks", "chunkSize": "3"}));
    let mut message = request("abcdefg");
    let result = split_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[0].message.body, b"abc");
    assert_eq!(frames.items[2].message.body, b"g");

    let node = mk(
        NodeKind::Split,
        json!({"mode": "chunks", "chunkSize": "3", "maxItems": "2"}),
    );
    let mut message = request("abcdefg");
    assert!(split_main(&node, &mut message, &mut ctx).is_err());

    let node = mk(NodeKind::Split, json!({"mode": "chunks", "chunkSize": "0"}));
    let mut message = request("abcdefg");
    assert!(split_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn split_seq_expands_and_reindexes() {
    let node = mk(
        NodeKind::Split,
        json!({"mode": "delimiter", "delimiter": ","}),
    );
    let mut seq = batch(&["a,b", "c"]);
    let mut ctx = ExecContext::new();
    let result = split_seq(&node, &mut seq, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[0].message.body, b"a");
    assert_eq!(
        frames.items[2].vars.get("seq.index").map(String::as_str),
        Some("2")
    );
}

// ---------- join ----------

#[test]
fn join_array_text_keyed_and_vars_union() {
    let mut ctx = ExecContext::new();

    // array：合并为 JSON 数组。
    let node = mk(NodeKind::Join, json!({"mode": "array"}));
    let mut seq = batch(&[r#"{"a":1}"#, "x"]);
    let mut message = request("orig");
    let result = join_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(message.body, br#"[{"a":1},"x"]"#);

    // text：分隔符拼接。
    let node = mk(NodeKind::Join, json!({"mode": "text", "separator": "|"}));
    let mut seq = batch(&["a", "b"]);
    join_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert_eq!(message.body, b"a|b");

    // keyedObject：keyProperty 分组。
    let node = mk(
        NodeKind::Join,
        json!({"mode": "keyedObject", "property": {"source": "jsonPointer", "selector": "id"}}),
    );
    let mut seq = batch(&[r#"{"id":"k1","v":1}"#, r#"{"id":"k2","v":2}"#]);
    join_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    let body: serde_json::Value = serde_json::from_slice(&message.body).unwrap();
    assert_eq!(body["k1"]["v"], serde_json::json!(1));
    assert_eq!(body["k2"]["v"], serde_json::json!(2));

    // 变量并集：后者覆盖。
    let node = mk(NodeKind::Join, json!({"mode": "text"}));
    let mut seq = batch(&["a", "b"]);
    seq.items[0]
        .vars
        .insert("tag".to_string(), "first".to_string());
    seq.items[1]
        .vars
        .insert("tag".to_string(), "second".to_string());
    join_seq(&node, &mut seq, &mut message, &mut ctx).unwrap();
    assert_eq!(ctx.get("tag"), Some("second"));
}
