use std::collections::HashMap;

use serde_json::json;

use super::super::MANUAL_PIPELINE_BLOCKED_PREFIX;
use super::{apply_manual_binding, parse_binding, BindingState};
use crate::pipeline::model::{Direction, Graph, HookPoint, Node, NodeKind, PipelineConfig};
use crate::pipeline::{PipelineService, PipelineStore};

fn graph(id: &str, name: &str, hook: HookPoint, direction: Direction, enabled: bool) -> Graph {
    let mut params = serde_json::Map::new();
    params.insert("codec".to_string(), json!("base64"));
    params.insert("target".to_string(), json!({"location": "body"}));
    Graph {
        id: id.to_string(),
        name: name.to_string(),
        hook,
        direction,
        enabled,
        nodes: vec![Node {
            id: "n1".to_string(),
            kind: NodeKind::Encode,
            name: "编码".to_string(),
            enabled: true,
            params,
            position: None,
            comment: String::new(),
        }],
        edges: vec![],
    }
}

fn service_with(graphs: Vec<Graph>) -> (tempfile::TempDir, PipelineService) {
    let config = PipelineConfig {
        enabled: false,
        graphs,
        ..Default::default()
    };
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("pipeline.yaml");
    std::fs::write(&user, serde_yaml::to_string(&config).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        dir.path().join("cache"),
        None,
    );
    (dir, service)
}

fn headers() -> HashMap<String, String> {
    let mut headers = HashMap::new();
    headers.insert("Content-Type".to_string(), "text/plain".to_string());
    headers
}

#[test]
fn prefix_is_stable() {
    assert_eq!(MANUAL_PIPELINE_BLOCKED_PREFIX, "MANUAL_PIPELINE_BLOCKED:");
}

#[test]
fn parse_binding_accepts_camel_and_snake_with_camel_priority() {
    let data = json!({
        "manualPipeline": {
            "encryptGraphId": " g-enc ",
            "encryptGraphName": "加密",
            "decryptGraphId": "g-dec",
            "decryptGraphName": "解密",
            "sourceRequestId": 12,
            "unknown": true
        },
        "manual_pipeline": { "encryptGraphId": "ignored" }
    });
    let BindingState::Valid(binding) = parse_binding(&data) else {
        panic!("应解析成功");
    };
    assert_eq!(binding.encrypt_graph_id, "g-enc");
    assert_eq!(binding.encrypt_graph_name.as_deref(), Some("加密"));
    assert_eq!(binding.decrypt_graph_id.as_deref(), Some("g-dec"));
    assert_eq!(binding.decrypt_graph_name.as_deref(), Some("解密"));
    assert_eq!(binding.source_request_id.as_deref(), Some("12"));

    let snake = json!({
        "manual_pipeline": {
            "encryptGraphId": "g-snake",
            "source_request_id": "7"
        }
    });
    let BindingState::Valid(binding) = parse_binding(&snake) else {
        panic!("snake 键应解析成功");
    };
    assert_eq!(binding.encrypt_graph_id, "g-snake");
    assert_eq!(binding.source_request_id.as_deref(), Some("7"));
}

#[test]
fn parse_binding_rejects_invalid_structures_as_present() {
    assert_eq!(parse_binding(&json!({})), BindingState::Absent);
    for data in [
        json!({"manualPipeline": null}),
        json!({"manualPipeline": "text"}),
        json!({"manualPipeline": {}}),
        json!({"manualPipeline": {"encryptGraphId": "   "}}),
        json!({"manualPipeline": {"encryptGraphId": 12}}),
        json!({"manual_pipeline": []}),
    ] {
        let state = parse_binding(&data);
        assert!(state.is_present(), "应视为携带绑定: {data}");
        assert!(
            matches!(state, BindingState::Invalid(_)),
            "应判为非法: {data}"
        );
    }
}

#[tokio::test]
async fn apply_binding_runs_strict_graph() {
    let (_dir, service) = service_with(vec![graph(
        "g-enc",
        "手动加密",
        HookPoint::Manual,
        Direction::Request,
        true,
    )]);
    let BindingState::Valid(binding) =
        parse_binding(&json!({"manualPipeline": {"encryptGraphId": "g-enc"}}))
    else {
        panic!("bind");
    };
    let (url, next_headers, body) = apply_manual_binding(
        &service,
        &binding,
        "POST",
        "http://a.test/x",
        &headers(),
        b"abc",
    )
    .await
    .unwrap();
    assert_eq!(url, "http://a.test/x");
    assert_eq!(body, b"YWJj");
    assert_eq!(
        next_headers.get("Content-Type").map(String::as_str),
        Some("text/plain")
    );
}

#[tokio::test]
async fn apply_binding_rejects_missing_disabled_non_manual_and_direction() {
    let (_dir, service) = service_with(vec![
        graph(
            "g-off",
            "停用图",
            HookPoint::Manual,
            Direction::Request,
            false,
        ),
        graph(
            "g-live",
            "自动图",
            HookPoint::PreSend,
            Direction::Request,
            true,
        ),
        graph(
            "g-resp",
            "响应图",
            HookPoint::Manual,
            Direction::Response,
            true,
        ),
    ]);
    for (graph_id, expected) in [
        ("ghost", "不存在"),
        ("g-off", "已停用"),
        ("g-live", "不是手动执行图"),
        ("g-resp", "方向不匹配"),
    ] {
        let BindingState::Valid(binding) =
            parse_binding(&json!({"manualPipeline": {"encryptGraphId": graph_id}}))
        else {
            panic!("bind");
        };
        let error = apply_manual_binding(
            &service,
            &binding,
            "POST",
            "http://a.test/",
            &headers(),
            b"abc",
        )
        .await
        .unwrap_err();
        assert!(error.contains(expected), "{graph_id}: {error}");
        assert!(!error.contains("abc"), "错误不得含明文: {error}");
    }
}

#[tokio::test]
async fn apply_binding_rejects_node_failure_and_noop() {
    let (_dir, service) = service_with(vec![
        graph(
            "g-enc",
            "加密图",
            HookPoint::Manual,
            Direction::Request,
            true,
        ),
        Graph {
            id: "g-noop".to_string(),
            name: "空图".to_string(),
            hook: HookPoint::Manual,
            direction: Direction::Request,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        },
    ]);
    // no-op：未改动报文必须拒绝。
    let BindingState::Valid(noop) =
        parse_binding(&json!({"manualPipeline": {"encryptGraphId": "g-noop"}}))
    else {
        panic!("bind");
    };
    let error = apply_manual_binding(
        &service,
        &noop,
        "POST",
        "http://a.test/",
        &headers(),
        b"abc",
    )
    .await
    .unwrap_err();
    assert!(error.contains("未修改报文"), "{error}");
    assert!(!error.contains("abc"));

    // 节点失败：错误带节点名与原因，不带明文。
    let mut failing = graph(
        "g-fail",
        "失败图",
        HookPoint::Manual,
        Direction::Request,
        true,
    );
    failing.nodes[0].kind = NodeKind::Decode;
    let failing_cfg = PipelineConfig {
        enabled: false,
        graphs: vec![failing],
        ..Default::default()
    };
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pipeline.yaml");
    std::fs::write(&path, serde_yaml::to_string(&failing_cfg).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&path, None)),
        dir.path().join("cache"),
        None,
    );
    let BindingState::Valid(fail_binding) =
        parse_binding(&json!({"manualPipeline": {"encryptGraphId": "g-fail"}}))
    else {
        panic!("bind");
    };
    let error = apply_manual_binding(
        &service,
        &fail_binding,
        "POST",
        "http://a.test/",
        &headers(),
        b"abc",
    )
    .await
    .unwrap_err();
    assert!(error.contains("失败图"), "{error}");
    assert!(
        error.contains("编码") || error.contains("n1") || error.contains("节点"),
        "{error}"
    );
    assert!(!error.contains("abc"), "错误不得含明文: {error}");
}

#[test]
fn validate_bound_url_rejects_unparseable_rewrites() {
    super::validate_bound_url("http://a.test/ok?x=1").unwrap();
    for bad in ["", "not a url", "http://[::1", "://missing-scheme"] {
        let error = super::validate_bound_url(bad).unwrap_err();
        assert!(error.contains("URL 无效"), "{bad}: {error}");
    }
}

#[tokio::test]
async fn apply_binding_rejects_same_value_change_as_noop() {
    let mut same_value = graph(
        "g-same",
        "同值改写",
        HookPoint::Manual,
        Direction::Request,
        true,
    );
    let mut params = serde_json::Map::new();
    params.insert(
        "rules".to_string(),
        json!([{
            "op": "set",
            "to": {"location": "header", "selector": "Content-Type"},
            "value": "text/plain"
        }]),
    );
    same_value.nodes[0].kind = NodeKind::Change;
    same_value.nodes[0].params = params;
    let (_dir, service) = service_with(vec![same_value]);
    let BindingState::Valid(binding) =
        parse_binding(&json!({"manualPipeline": {"encryptGraphId": "g-same"}}))
    else {
        panic!("bind");
    };
    let error = apply_manual_binding(
        &service,
        &binding,
        "POST",
        "http://a.test/",
        &headers(),
        b"abc",
    )
    .await
    .unwrap_err();
    assert!(error.contains("未修改报文"), "{error}");
    assert!(!error.contains("abc"), "{error}");
}
