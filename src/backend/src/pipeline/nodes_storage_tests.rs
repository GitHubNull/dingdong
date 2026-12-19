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

#[tokio::test]
async fn file_write_then_read_roundtrip() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("out").join("note.txt");
    let write = mk(
        NodeKind::FileWrite,
        json!({"path": path.to_string_lossy(), "contentSource": "template", "template": "hello-{{method}}", "createParent": true}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = file_write_main(&write, &mut message, &mut ctx)
        .await
        .unwrap();
    assert!(!result.changed);
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "hello-POST");

    // 读取到变量。
    let read = mk(NodeKind::FileRead, json!({"path": path.to_string_lossy()}));
    let result = file_read_main(&read, &mut message, &mut ctx).await.unwrap();
    assert!(!result.changed);
    assert_eq!(ctx.get("fileContent"), Some("hello-POST"));

    // base64 编码读取到 body。
    let read = mk(
        NodeKind::FileRead,
        json!({"path": path.to_string_lossy(), "encoding": "base64", "output": {"location": "body"}}),
    );
    let result = file_read_main(&read, &mut message, &mut ctx).await.unwrap();
    assert!(result.changed);
    assert_eq!(message.body, b"aGVsbG8tUE9TVA==");
}

#[tokio::test]
async fn file_write_append_and_var_source() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("log.txt");
    let append = mk(
        NodeKind::FileWrite,
        json!({"path": path.to_string_lossy(), "contentSource": "var", "varName": "line", "append": true}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    ctx.set("line", "one-");
    file_write_main(&append, &mut message, &mut ctx)
        .await
        .unwrap();
    ctx.set("line", "two");
    file_write_main(&append, &mut message, &mut ctx)
        .await
        .unwrap();
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "one-two");
}

#[tokio::test]
async fn file_nodes_reject_relative_and_dotdot() {
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let node = mk(NodeKind::FileWrite, json!({"path": "relative/out.txt"}));
    assert!(file_write_main(&node, &mut message, &mut ctx)
        .await
        .is_err());
    let node = mk(NodeKind::FileRead, json!({"path": "/tmp/../etc/passwd"}));
    assert!(file_read_main(&node, &mut message, &mut ctx).await.is_err());
    let node = mk(
        NodeKind::FileRead,
        json!({"path": "/nonexistent/dd-none.bin"}),
    );
    assert!(file_read_main(&node, &mut message, &mut ctx).await.is_err());
}

#[tokio::test]
async fn file_write_seq_uses_frame_path_templates() {
    let dir = tempfile::tempdir().unwrap();
    let pattern = dir.path().join("frame-{{seq.index}}.txt");
    let node = mk(
        NodeKind::FileWrite,
        json!({"path": pattern.to_string_lossy()}),
    );
    let mut seq = SeqBatch {
        items: (0..2)
            .map(|index| {
                let mut vars = BTreeMap::new();
                vars.insert("seq.index".to_string(), index.to_string());
                SeqItem {
                    message: request(&format!("body-{index}")),
                    vars,
                }
            })
            .collect(),
    };
    let mut ctx = ExecContext::new();
    let result = file_write_seq(&node, &mut seq, &mut ctx).await.unwrap();
    assert_eq!(result.frames_out, 2);
    assert_eq!(
        std::fs::read_to_string(dir.path().join("frame-0.txt")).unwrap(),
        "body-0"
    );
    assert_eq!(
        std::fs::read_to_string(dir.path().join("frame-1.txt")).unwrap(),
        "body-1"
    );
}
