use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::engine_types::{SeqBatch, SeqItem};
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Json,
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
fn json_pretty_minify_validate_extract() {
    let mut ctx = ExecContext::new();

    // pretty。
    let node = mk(json!({"action": "pretty"}));
    let mut message = request(r#"{"a":1}"#);
    assert!(json_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"{\n  \"a\": 1\n}");

    // minify。
    let node = mk(json!({"action": "minify"}));
    let mut message = request("{ \"a\" : 1 }");
    assert!(json_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, br#"{"a":1}"#);

    // validate：合法透传，非法报错。
    let node = mk(json!({"action": "validate"}));
    let result = json_main(&node, &mut message, &mut ctx).unwrap();
    assert!(!result.changed);
    let mut bad = request("{bad");
    assert!(json_main(&node, &mut bad, &mut ctx).is_err());

    // extract 写 body。
    let node = mk(json!({"action": "extract", "selector": "data.secret"}));
    let mut message = request(r#"{"data":{"secret":"v"}}"#);
    assert!(json_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"v");

    // extract 未命中报错。
    let node = mk(json!({"action": "extract", "selector": "nope"}));
    assert!(json_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn json_many_expands_array_to_frames() {
    let node = mk(json!({"many": true}));
    let mut message = request(r#"[1,"x",{"k":true}]"#);
    let mut ctx = ExecContext::new();
    let result = json_main(&node, &mut message, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.frames(), 3);
    assert_eq!(frames.items[1].message.body, br#""x""#);
    assert_eq!(frames.items[2].message.body, br#"{"k":true}"#);

    // 非数组报错。
    let mut message = request(r#"{"a":1}"#);
    assert!(json_main(&node, &mut message, &mut ctx).is_err());
}

#[test]
fn json_seq_processes_each_frame() {
    let node = mk(json!({"action": "minify"}));
    let mut seq = SeqBatch {
        items: vec![
            SeqItem {
                message: request("{ \"a\" : 1 }"),
                vars: BTreeMap::new(),
            },
            SeqItem {
                message: request("[ 1, 2 ]"),
                vars: BTreeMap::new(),
            },
        ],
    };
    let mut ctx = ExecContext::new();
    let result = json_seq(&node, &mut seq, &mut ctx).unwrap();
    let (_, frames) = &result.seq_ports[0];
    assert_eq!(frames.items[0].message.body, br#"{"a":1}"#);
    assert_eq!(frames.items[1].message.body, b"[1,2]");
}
