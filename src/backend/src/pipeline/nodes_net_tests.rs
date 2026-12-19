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

fn response(status: u16, body: &str) -> HookMessage {
    HookMessage::response(
        status,
        BTreeMap::new(),
        body.as_bytes().to_vec(),
        "GET",
        "http://a.test/",
    )
}

// ---------- httpIn ----------

#[test]
fn http_in_matches_method_url_status() {
    let node = mk(
        NodeKind::HttpIn,
        json!({"direction": "request", "methods": "POST,PUT", "urlMatch": "prefix", "urlPattern": "http://a.test/"}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = http_in_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);

    // 方法不匹配 → 端口 1。
    let node = mk(NodeKind::HttpIn, json!({"methods": "GET"}));
    let result = http_in_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![1]);

    // 响应方向 + statusMatch 2xx。
    let node = mk(
        NodeKind::HttpIn,
        json!({"direction": "response", "statusMatch": "2xx"}),
    );
    let mut ok = response(204, "x");
    let result = http_in_main(&node, &mut ok, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);
    let mut fail = response(404, "x");
    let result = http_in_main(&node, &mut fail, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![1]);
}

#[test]
fn http_in_rejects_bad_regex() {
    let node = mk(
        NodeKind::HttpIn,
        json!({"urlMatch": "regex", "urlPattern": "("}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(http_in_main(&node, &mut message, &mut ctx).is_err());
}

// ---------- httpResponse ----------

#[test]
fn http_response_rewrites_response_and_passes_request() {
    let node = mk(
        NodeKind::HttpResponse,
        json!({"statusCode": "201", "headers": "X-Made: {{method}}", "body": "made-{{url}}"}),
    );
    let mut message = response(200, "orig");
    let mut ctx = ExecContext::new();
    let result = http_response_main(&node, &mut message, &mut ctx).unwrap();
    assert!(result.changed);
    assert_eq!(message.status_code, 201);
    assert_eq!(
        message.headers.get("X-Made").map(String::as_str),
        Some("GET")
    );
    assert_eq!(message.body, b"made-http://a.test/");

    // 请求帧透传。
    let mut req = request("x");
    let result = http_response_main(&node, &mut req, &mut ctx).unwrap();
    assert!(!result.changed);

    // 非法状态码 → 错误。
    let node = mk(NodeKind::HttpResponse, json!({"statusCode": "99"}));
    let mut message = response(200, "x");
    assert!(http_response_main(&node, &mut message, &mut ctx).is_err());
}
