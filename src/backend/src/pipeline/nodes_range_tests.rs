use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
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

// ---------- range ----------

#[test]
fn range_scale_clamp_wrap_and_passthrough() {
    let params = |mode: &str| json!({"property": {"source": "body"}, "minIn": "0", "maxIn": "10", "minOut": "0", "maxOut": "100", "mode": mode, "output": {"location": "body"}});
    let mut message = request("5");
    let mut ctx = ExecContext::new();
    let node = mk(NodeKind::Range, params("scaleClamp"));
    assert!(range_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"50");

    // 超出范围 clamp 到 100。
    let mut message = request("15");
    assert!(range_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"100");

    // wrap：15 → 150 mod 100 = 50。
    let node = mk(NodeKind::Range, params("wrap"));
    let mut message = request("15");
    assert!(range_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(message.body, b"50");

    // 非数字原样通过。
    let node = mk(NodeKind::Range, params("scaleClamp"));
    let mut message = request("not-a-number");
    let result = range_main(&node, &mut message, &mut ctx).unwrap();
    assert!(!result.changed);
    assert_eq!(message.body, b"not-a-number");
}

#[test]
fn range_as_number_typed_write() {
    let node = mk(
        NodeKind::Range,
        json!({"property": {"source": "jsonPointer", "selector": "v"}, "minIn": "0", "maxIn": "1", "minOut": "0", "maxOut": "10", "output": {"location": "jsonPointer", "selector": "out"}, "asNumber": true}),
    );
    let mut message = request(r#"{"v":"0.5","out":0}"#);
    let mut ctx = ExecContext::new();
    assert!(range_main(&node, &mut message, &mut ctx).unwrap().changed);
    assert_eq!(
        String::from_utf8(message.body).unwrap(),
        r#"{"out":5,"v":"0.5"}"#
    );
}

#[test]
fn range_rejects_invalid_bounds() {
    let node = mk(
        NodeKind::Range,
        json!({"minIn": "1", "maxIn": "1", "minOut": "0", "maxOut": "1", "output": {"var": "x"}}),
    );
    let mut message = request("1");
    let mut ctx = ExecContext::new();
    assert!(range_main(&node, &mut message, &mut ctx).is_err());
}

// ---------- textTemplate ----------

#[test]
fn text_template_expands_builtin_and_vars() {
    let node = mk(
        NodeKind::TextTemplate,
        json!({"template": "{{method}} {{url}} {{who}}", "output": {"location": "body"}}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    ctx.set("who", "world");
    assert!(
        text_template_main(&node, &mut message, &mut ctx)
            .unwrap()
            .changed
    );
    assert_eq!(message.body, b"POST http://a.test/?token=t1 world");
}

#[test]
fn text_template_requires_output() {
    let node = mk(NodeKind::TextTemplate, json!({"template": "x"}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(text_template_main(&node, &mut message, &mut ctx).is_err());
}
