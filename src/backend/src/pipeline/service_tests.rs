use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use serde_json::json;

use crate::events::{EventSink, PIPELINE_DEBUG};

use super::super::model::*;
use super::super::ports::HookMessage;
use super::super::service::PipelineService;
use super::super::store::PipelineStore;

fn service_with(config: &PipelineConfig) -> (tempfile::TempDir, PipelineService) {
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("pipeline.yaml");
    std::fs::write(&user, serde_yaml::to_string(config).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        dir.path().join("cache"),
        None,
    );
    (dir, service)
}

fn base64_encode_graph(hook: HookPoint, direction: Direction) -> Graph {
    let mut params = serde_json::Map::new();
    params.insert("codec".to_string(), json!("base64"));
    params.insert("target".to_string(), json!({"location": "body"}));
    Graph {
        id: "g1".to_string(),
        name: "编码图".to_string(),
        hook,
        direction,
        enabled: true,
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

#[tokio::test]
async fn run_applies_matching_hook_and_direction() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![base64_encode_graph(HookPoint::PreSend, Direction::Request)],
        ..Default::default()
    };
    let (_dir, service) = service_with(&config);

    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let results = service.run(HookPoint::PreSend, &mut request).await;
    assert_eq!(results.len(), 1);
    assert!(results[0].applied);
    assert_eq!(request.body, b"YWJj");

    // 方向不匹配：响应方向不执行请求方向的图。
    let mut response = HookMessage::response(
        200,
        BTreeMap::new(),
        b"abc".to_vec(),
        "GET",
        "http://a.test/",
    );
    let results = service.run(HookPoint::PreSend, &mut response).await;
    assert!(results.is_empty());
    assert_eq!(response.body, b"abc");

    // 钩子不匹配。
    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    assert!(service
        .run(HookPoint::PreDisplay, &mut request)
        .await
        .is_empty());
}

#[tokio::test]
async fn disabled_global_or_graph_short_circuits() {
    let mut config = PipelineConfig {
        enabled: true,
        graphs: vec![base64_encode_graph(HookPoint::PreSend, Direction::Both)],
        ..Default::default()
    };
    config.enabled = false;
    let (_dir, service) = service_with(&config);
    assert!(!service.has_live_graph(HookPoint::PreSend, Direction::Request));

    config.enabled = true;
    config.graphs[0].enabled = false;
    let (_dir, service) = service_with(&config);
    assert!(!service.has_live_graph(HookPoint::PreSend, Direction::Request));
}

#[tokio::test]
async fn reload_picks_up_file_changes() {
    let config = PipelineConfig::default();
    let (_dir, service) = service_with(&config);
    assert!(service.config().graphs.is_empty());

    let mut updated = PipelineConfig {
        enabled: true,
        graphs: vec![base64_encode_graph(HookPoint::PreDisplay, Direction::Both)],
        ..Default::default()
    };
    updated.normalize();
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("pipeline.yaml");
    std::fs::write(&user, serde_yaml::to_string(&updated).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        dir.path().join("cache"),
        None,
    );
    assert_eq!(service.config().graphs.len(), 1);
    assert!(service.has_live_graph(HookPoint::PreDisplay, Direction::Response));
}

#[tokio::test]
async fn test_run_returns_outcomes_and_final_message() {
    let config = PipelineConfig::default();
    let (_dir, service) = service_with(&config);
    let graph = base64_encode_graph(HookPoint::PreDisplay, Direction::Both);
    let message = HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let (result, final_message, _ctx) = service.test_run(&graph, &message, None).await.unwrap();
    assert!(result.applied);
    assert_eq!(final_message.body, b"YWJj");
    assert_eq!(result.steps.len(), 1);
    assert_eq!(result.steps[0].node_id, "n1");
    assert_eq!(result.steps[0].message.body, b"YWJj");
}

fn node(id: &str, kind: NodeKind, params: serde_json::Value) -> Node {
    Node {
        id: id.to_string(),
        kind,
        name: id.to_string(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

type CapturedEvents = Arc<Mutex<Vec<(String, serde_json::Value)>>>;

fn capture_service(
    config: &PipelineConfig,
) -> (tempfile::TempDir, PipelineService, CapturedEvents) {
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink: EventSink = {
        let events = Arc::clone(&events);
        Arc::new(move |name, payload| {
            events.lock().unwrap().push((name.to_string(), payload));
        })
    };
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("pipeline.yaml");
    std::fs::write(&user, serde_yaml::to_string(config).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        dir.path().join("cache"),
        None,
    )
    .with_emitter(sink);
    (dir, service, events)
}

fn inject_graph() -> Graph {
    let encode_params = json!({"codec": "base64", "target": {"location": "body"}});
    Graph {
        id: "g-inject".to_string(),
        name: "注入图".to_string(),
        hook: HookPoint::PreDisplay,
        direction: Direction::Both,
        enabled: true,
        nodes: vec![
            node(
                "i1",
                NodeKind::Inject,
                json!({
                    "method": "POST",
                    "url": "http://seed.test/api",
                    "headers": "X-Token: abc\nContent-Type: text/plain",
                    "body": "seed",
                    "vars": "env=prod\nnote=hi"
                }),
            ),
            node("n1", NodeKind::Encode, encode_params.clone()),
            node("side", NodeKind::Encode, encode_params),
        ],
        edges: vec![Edge {
            from: "i1".into(),
            to: "n1".into(),
        }],
    }
}

#[tokio::test]
async fn inject_run_seeds_message_and_runs_only_downstream() {
    let (_dir, service) = service_with(&PipelineConfig::default());
    let graph = inject_graph();
    let (result, message, ctx) = service.inject_run(&graph, "i1", None).await.unwrap();
    assert!(result.outcomes.iter().all(|outcome| outcome.ok));
    assert_eq!(result.outcomes.len(), 2);
    assert_eq!(message.method, "POST");
    assert_eq!(message.url, "http://seed.test/api");
    assert_eq!(
        message.headers.get("X-Token").map(String::as_str),
        Some("abc")
    );
    assert_eq!(message.body, b"c2VlZA==");
    assert_eq!(ctx.get("env"), Some("prod"));
    assert_eq!(ctx.get("note"), Some("hi"));
    assert_eq!(result.steps.len(), 2);
    assert_eq!(result.steps[0].node_id, "i1");
    assert_eq!(result.steps[0].message.body, b"seed");
    assert_eq!(result.steps[1].node_id, "n1");
    assert_eq!(result.steps[1].message.body, b"c2VlZA==");
}

#[tokio::test]
async fn inject_run_rejects_non_inject_node() {
    let (_dir, service) = service_with(&PipelineConfig::default());
    let graph = inject_graph();
    let error = service.inject_run(&graph, "n1", None).await.unwrap_err();
    assert!(error.contains("注入节点"));
    assert!(service.inject_run(&graph, "ghost", None).await.is_err());
}

#[tokio::test]
async fn inject_run_uses_response_direction_and_status() {
    let (_dir, service) = service_with(&PipelineConfig::default());
    let mut graph = inject_graph();
    let inject = graph.nodes.iter_mut().find(|node| node.id == "i1").unwrap();
    inject.params.insert("direction".into(), json!("response"));
    inject.params.insert("statusCode".into(), json!(201));
    let (_result, message, _ctx) = service.inject_run(&graph, "i1", None).await.unwrap();
    assert_eq!(message.direction, Direction::Response);
    assert_eq!(message.status_code, 201);
}

fn debug_graph(listen_live: bool) -> Graph {
    Graph {
        id: "g-debug".to_string(),
        name: "调试图".to_string(),
        hook: HookPoint::PreSend,
        direction: Direction::Request,
        enabled: true,
        nodes: vec![node(
            "d1",
            NodeKind::Debug,
            json!({"output": "all", "label": "探针", "listenLive": listen_live}),
        )],
        edges: vec![],
    }
}

#[tokio::test]
async fn live_run_emits_debug_event_only_when_listen_live() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![debug_graph(true)],
        ..Default::default()
    };
    let (_dir, service, events) = capture_service(&config);
    let mut message =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"ping".to_vec());
    let results = service.run(HookPoint::PreSend, &mut message).await;
    assert_eq!(results.len(), 1);
    {
        let captured = events.lock().unwrap();
        assert_eq!(captured.len(), 1);
        assert_eq!(captured[0].0.as_str(), PIPELINE_DEBUG);
        let payload = &captured[0].1;
        assert_eq!(payload["source"], json!("live"));
        assert_eq!(payload["graphId"], json!("g-debug"));
        assert_eq!(payload["nodeId"], json!("d1"));
        assert_eq!(payload["label"], json!("探针"));
        assert_eq!(payload["ok"], json!(true));
        assert_eq!(payload["message"]["bodyBase64"], json!("cGluZw=="));
    }

    let config = PipelineConfig {
        enabled: true,
        graphs: vec![debug_graph(false)],
        ..Default::default()
    };
    let (_dir, service, events) = capture_service(&config);
    let mut message =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"ping".to_vec());
    service.run(HookPoint::PreSend, &mut message).await;
    assert!(events.lock().unwrap().is_empty());
}

#[tokio::test]
async fn test_run_prefers_draft_scripts_over_saved_config() {
    // 草稿脚本库优先于已保存配置：未保存的 goScript 节点也能试算。
    let (_dir, service) = service_with(&PipelineConfig::default());
    let mut params = serde_json::Map::new();
    params.insert("scriptId".to_string(), json!("s-draft"));
    let graph = Graph {
        id: "g-go".to_string(),
        name: "脚本图".to_string(),
        hook: HookPoint::PreSend,
        direction: Direction::Request,
        enabled: true,
        nodes: vec![Node {
            id: "g1".to_string(),
            kind: NodeKind::GoScript,
            name: "脚本".to_string(),
            enabled: true,
            params,
            position: None,
            comment: String::new(),
        }],
        edges: vec![],
    };
    let message = HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"x".to_vec());

    // 空草稿脚本库：脚本未找到。
    let (missing, _m, _c) = service.test_run(&graph, &message, Some(&[])).await.unwrap();
    let error = missing.outcomes[0].error.as_deref().unwrap_or("");
    assert!(
        error.contains("脚本 s-draft 不存在"),
        "unexpected error: {error}"
    );

    // 草稿脚本库含该脚本：错误不再是「不存在」（命中草稿库、进入编译阶段）。
    let draft = GoScriptDef {
        id: "s-draft".to_string(),
        name: "draft".to_string(),
        source: "package main\nfunc broken(".to_string(),
        files: vec![],
        description: String::new(),
    };
    let (found, _m2, _c2) = service
        .test_run(&graph, &message, Some(std::slice::from_ref(&draft)))
        .await
        .unwrap();
    let error2 = found.outcomes[0].error.as_deref().unwrap_or("");
    assert!(
        !error2.contains("脚本 s-draft 不存在"),
        "unexpected error: {error2}"
    );
}
