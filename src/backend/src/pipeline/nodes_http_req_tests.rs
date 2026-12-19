use std::collections::BTreeMap;

use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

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
        "http://a.test/api?token=t1",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

// ---------- httpRequest ----------

async fn stub_server(status: u16, body: &'static str) -> u16 {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = listener.local_addr().unwrap().port();
    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = listener.accept().await else {
                return;
            };
            let mut buffer = vec![0u8; 8192];
            let _ = socket.read(&mut buffer).await;
            let response = format!(
                "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            let _ = socket.write_all(response.as_bytes()).await;
        }
    });
    port
}

#[tokio::test]
async fn http_request_2xx_port_and_save_as() {
    let port = stub_server(200, r#"{"token":"abc"}"#).await;
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": format!("http://127.0.0.1:{port}/cb"), "saveAs": "tok", "extractPointer": "token", "statusSaveAs": "st"}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = http_request_main(&node, &mut message, &mut ctx)
        .await
        .unwrap();
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(ctx.get("tok"), Some("abc"));
    assert_eq!(ctx.get("st"), Some("200"));

    // 404 → 端口 1。
    let port = stub_server(404, "no").await;
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": format!("http://127.0.0.1:{port}/")}),
    );
    let result = http_request_main(&node, &mut message, &mut ctx)
        .await
        .unwrap();
    assert_eq!(result.main_ports, vec![1]);
}

#[tokio::test]
async fn http_request_write_back_body_and_scheme_guard() {
    let port = stub_server(200, "resp-body").await;
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": format!("http://127.0.0.1:{port}/"), "writeBack": "body"}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = http_request_main(&node, &mut message, &mut ctx)
        .await
        .unwrap();
    assert!(result.changed);
    assert_eq!(message.body, b"resp-body");

    // 非 http/https URL → 错误。
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": "file:///etc/passwd"}),
    );
    assert!(http_request_main(&node, &mut message, &mut ctx)
        .await
        .is_err());

    // 不可达端口 → 网络错误。
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": "http://127.0.0.1:1/", "timeoutMs": 1000}),
    );
    assert!(http_request_main(&node, &mut message, &mut ctx)
        .await
        .is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn http_request_seq_frame_limit() {
    let node = mk(
        NodeKind::HttpRequest,
        json!({"method": "GET", "url": "http://127.0.0.1:1/"}),
    );
    let items = (0..21)
        .map(|_| SeqItem {
            message: request("x"),
            vars: BTreeMap::new(),
        })
        .collect();
    let mut seq = SeqBatch { items };
    let mut ctx = ExecContext::new();
    assert!(http_request_seq(&node, &mut seq, &mut ctx).await.is_err());
}
