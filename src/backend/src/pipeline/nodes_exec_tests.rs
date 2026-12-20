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
        kind: NodeKind::Exec,
        name: "执行命令".to_string(),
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
async fn exec_stdout_to_body_and_exit_code_port() {
    let node = mk(json!({
        "program": "/bin/echo",
        "args": "-n\nhello-exec",
        "stdoutTo": "body",
        "saveExitCodeAs": "rc"
    }));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = exec_main(&node, &mut message, &mut ctx).await.unwrap();
    assert!(result.changed);
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(message.body, b"hello-exec");
    assert_eq!(ctx.get("rc"), Some("0"));

    // 非 0 退出码 → 端口 1。
    let node = mk(json!({"program": "/bin/false"}));
    let result = exec_main(&node, &mut message, &mut ctx).await.unwrap();
    assert_eq!(result.main_ports, vec![1]);
}

#[tokio::test]
async fn exec_stdin_body_and_stdout_var() {
    let node = mk(json!({
        "program": "/bin/cat",
        "stdin": "body",
        "stdoutTo": "var",
        "saveAs": "captured"
    }));
    let mut message = request("stdin-payload");
    let mut ctx = ExecContext::new();
    let result = exec_main(&node, &mut message, &mut ctx).await.unwrap();
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(ctx.get("captured"), Some("stdin-payload"));
}

#[tokio::test]
async fn exec_rejects_missing_program_and_timeout() {
    let node = mk(json!({"program": "  "}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(exec_main(&node, &mut message, &mut ctx).await.is_err());

    // 启动失败（不存在的程序）→ 错误。
    let node = mk(json!({"program": "/nonexistent/dd-no-such-bin"}));
    assert!(exec_main(&node, &mut message, &mut ctx).await.is_err());

    // 超时 → 错误。
    let node = mk(json!({"program": "/bin/sleep", "args": "5", "timeoutMs": 1000}));
    assert!(exec_main(&node, &mut message, &mut ctx).await.is_err());
}

#[test]
fn exec_parses_string_timeout_ms() {
    let message = request("x");
    let ctx = ExecContext::new();
    let env = EvalEnv::main(&message, &ctx);

    let node = mk(json!({"program": "/bin/echo", "timeoutMs": "2500"}));
    let plan = parse_exec(&node, &env).unwrap();
    assert_eq!(plan.timeout, Duration::from_millis(2500));

    let node = mk(json!({"program": "/bin/echo", "timeoutMs": ""}));
    let plan = parse_exec(&node, &env).unwrap();
    assert_eq!(plan.timeout, DEFAULT_NODE_TIMEOUT);
}

#[tokio::test]
async fn exec_seq_routes_by_exit_code() {
    let node = mk(
        json!({"program": "/bin/sh", "args": "-c\nexit $(( $(cat | wc -c) % 2 ))", "stdin": "body"}),
    );
    let mut seq = SeqBatch {
        items: vec![
            SeqItem {
                message: request("a"),
                vars: BTreeMap::new(),
            },
            SeqItem {
                message: request("bb"),
                vars: BTreeMap::new(),
            },
        ],
    };
    let mut ctx = ExecContext::new();
    let result = exec_seq(&node, &mut seq, &mut ctx).await.unwrap();
    assert_eq!(result.seq_ports.len(), 2);
    assert_eq!(result.seq_ports[0].0, 0);
    assert_eq!(result.seq_ports[0].1.frames(), 1);
    assert_eq!(result.seq_ports[1].0, 1);
    assert_eq!(result.seq_ports[1].1.frames(), 1);

    // 超 10 帧拒绝。
    let items = (0..11)
        .map(|_| SeqItem {
            message: request("x"),
            vars: BTreeMap::new(),
        })
        .collect();
    let mut seq = SeqBatch { items };
    assert!(exec_seq(&node, &mut seq, &mut ctx).await.is_err());
}
