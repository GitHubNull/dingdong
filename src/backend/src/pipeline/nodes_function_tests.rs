use std::collections::BTreeMap;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::engine_types::{SeqBatch, SeqItem};
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn cache_dir() -> std::path::PathBuf {
    std::env::temp_dir().join("dingdong-pipeline-fn-tests")
}

fn mk(params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::Function,
        name: "函数".to_string(),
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

#[tokio::test]
async fn function_main_single_output_applies_and_routes() {
    let code = r#"
func handle(msg *FnMessage) ([]FnOutput, error) {
    body, err := msg.Payload()
    if err != nil {
        return nil, err
    }
    out := FnOutput{Port: 2}
    out.SetPayload(append(body, '-'))
    out.SetVars = map[string]string{"seen": "yes"}
    return []FnOutput{out}, nil
}
"#;
    let node = mk(json!({"code": code}));
    let mut message = request("abc");
    let mut ctx = ExecContext::new();
    let result = function_main(&node, &cache_dir(), &mut message, &mut ctx)
        .await
        .unwrap();
    assert!(result.changed);
    assert_eq!(result.main_ports, vec![2]);
    assert_eq!(message.body, b"abc-");
    assert_eq!(ctx.get("seen"), Some("yes"));
}

#[tokio::test]
async fn function_main_multi_output_becomes_seq_buckets() {
    let code = r#"
func handle(msg *FnMessage) ([]FnOutput, error) {
    one := FnOutput{Port: 0}
    one.SetPayload([]byte("a"))
    two := FnOutput{Port: 1}
    two.SetPayload([]byte("b"))
    return []FnOutput{one, two}, nil
}
"#;
    let node = mk(json!({"code": code}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = function_main(&node, &cache_dir(), &mut message, &mut ctx)
        .await
        .unwrap();
    assert!(!result.changed); // 多输出不碰工作副本
    assert_eq!(result.seq_ports.len(), 2);
    assert_eq!(result.seq_ports[0].0, 0);
    assert_eq!(result.seq_ports[1].0, 1);
    assert_eq!(result.frames_out, 2);
    assert_eq!(message.body, b"x");
}

#[tokio::test]
async fn function_drop_outputs_and_panic_fail_open() {
    // 全部 Drop → 不激活下游。
    let code = r#"
func handle(msg *FnMessage) ([]FnOutput, error) {
    return []FnOutput{{Port: 0, Drop: true}}, nil
}
"#;
    let node = mk(json!({"code": code}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = function_main(&node, &cache_dir(), &mut message, &mut ctx)
        .await
        .unwrap();
    assert_eq!(result.main_ports.len(), 0);
    assert_eq!(result.dropped, 1);

    // panic → 错误（图级 fail-open）。
    let node = mk(
        json!({"code": "func handle(msg *FnMessage) ([]FnOutput, error) {\n    panic(\"boom\")\n}\n"}),
    );
    assert!(function_main(&node, &cache_dir(), &mut message, &mut ctx)
        .await
        .is_err());

    // Go 编译错误 → 错误。
    let node = mk(json!({"code": "func handle(哎呀"}));
    assert!(function_main(&node, &cache_dir(), &mut message, &mut ctx)
        .await
        .is_err());
}

#[tokio::test]
async fn function_seq_processes_frames_in_batch() {
    let code = r##"
func handle(msg *FnMessage) ([]FnOutput, error) {
    out := FnOutput{Port: msg.PartIndex % 2}
    out.SetPayload([]byte(msg.PayloadText + "#" + msg.Vars["seq.index"]))
    return []FnOutput{out}, nil
}
"##;
    let node = mk(json!({"code": code}));
    let mut seq = batch(&["a", "b", "c"]);
    for (index, item) in seq.items.iter_mut().enumerate() {
        item.vars.insert("seq.index".to_string(), index.to_string());
    }
    let mut ctx = ExecContext::new();
    let result = function_seq(&node, &cache_dir(), &mut seq, &mut ctx)
        .await
        .unwrap();
    assert_eq!(result.frames_in, 3);
    assert_eq!(result.frames_out, 3);
    // 端口 0：帧 0、2；端口 1：帧 1。
    let (port0, batch0) = &result.seq_ports[0];
    let (port1, batch1) = &result.seq_ports[1];
    assert_eq!(*port0, 0);
    assert_eq!(batch0.frames(), 2);
    assert_eq!(*port1, 1);
    assert_eq!(batch1.frames(), 1);
    assert_eq!(batch0.items[0].message.body, b"a#0");
    assert_eq!(batch1.items[0].message.body, b"b#1");
}

#[test]
fn render_runner_contains_handle_entry() {
    let rendered = super::super::fn_node::render_runner(
        "func handle(msg *FnMessage) ([]FnOutput, error) { return nil, nil }\n",
    );
    assert!(rendered.contains("safeHandle"));
    assert!(rendered.contains("FnWireInput"));
}

#[tokio::test]
async fn function_seq_allows_more_than_64_one_to_one_frames() {
    let code = r#"
func handle(msg *FnMessage) ([]FnOutput, error) {
    out := FnOutput{Port: 0}
    out.SetPayload([]byte(msg.PayloadText))
    return []FnOutput{out}, nil
}
"#;
    let node = mk(json!({"code": code}));
    let payloads = vec!["x"; 70];
    let mut seq = batch(&payloads);
    let mut ctx = ExecContext::new();
    let result = function_seq(&node, &cache_dir(), &mut seq, &mut ctx)
        .await
        .unwrap();
    assert_eq!(result.frames_in, 70);
    assert_eq!(result.frames_out, 70);
    assert_eq!(result.seq_ports[0].1.frames(), 70);
}
