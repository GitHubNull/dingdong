use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use serde_json::json;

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

fn codec_graph(
    id: &str,
    hook: HookPoint,
    direction: Direction,
    kind: NodeKind,
    enabled: bool,
) -> Graph {
    let mut params = serde_json::Map::new();
    params.insert("codec".to_string(), json!("base64"));
    params.insert("target".to_string(), json!({"location": "body"}));
    Graph {
        id: id.to_string(),
        name: format!("图-{id}"),
        hook,
        direction,
        enabled,
        nodes: vec![Node {
            id: "n1".to_string(),
            kind,
            name: "编解码".to_string(),
            enabled: true,
            params,
            position: None,
            comment: String::new(),
        }],
        edges: vec![],
    }
}

#[tokio::test]
async fn manual_run_ignores_global_switch() {
    let config = PipelineConfig {
        enabled: false,
        graphs: vec![codec_graph(
            "gm",
            HookPoint::Manual,
            Direction::Request,
            NodeKind::Encode,
            true,
        )],
        ..Default::default()
    };
    let (_dir, service) = service_with(&config);
    let snapshot = service.config();
    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let outcome = service
        .run_manual_graph(&snapshot, "gm", Direction::Request, &mut request)
        .await
        .unwrap();
    assert_eq!(outcome.graph_id, "gm");
    assert_eq!(outcome.graph_name, "图-gm");
    assert!(outcome.result.applied);
    assert!(outcome.result.steps.is_empty());
    assert_eq!(request.body, b"YWJj");
}

#[tokio::test]
async fn manual_run_rejects_conditions_and_matches_directions() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![
            codec_graph(
                "gm-req",
                HookPoint::Manual,
                Direction::Request,
                NodeKind::Encode,
                true,
            ),
            codec_graph(
                "gm-off",
                HookPoint::Manual,
                Direction::Both,
                NodeKind::Encode,
                false,
            ),
            codec_graph(
                "g-live",
                HookPoint::PreSend,
                Direction::Request,
                NodeKind::Encode,
                true,
            ),
            codec_graph(
                "gm-both",
                HookPoint::Manual,
                Direction::Both,
                NodeKind::Encode,
                true,
            ),
        ],
        ..Default::default()
    };
    let (_dir, service) = service_with(&config);
    let snapshot = service.config();
    let mut request =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let missing = service
        .run_manual_graph(&snapshot, "ghost", Direction::Request, &mut request)
        .await
        .unwrap_err();
    assert!(missing.contains("不存在"), "{missing}");
    let non_manual = service
        .run_manual_graph(&snapshot, "g-live", Direction::Request, &mut request)
        .await
        .unwrap_err();
    assert!(non_manual.contains("不是手动执行图"), "{non_manual}");
    let disabled = service
        .run_manual_graph(&snapshot, "gm-off", Direction::Request, &mut request)
        .await
        .unwrap_err();
    assert!(disabled.contains("已停用"), "{disabled}");
    let mismatch = service
        .run_manual_graph(&snapshot, "gm-req", Direction::Response, &mut request)
        .await
        .unwrap_err();
    assert!(mismatch.contains("方向不匹配"), "{mismatch}");
    assert!(service
        .run_manual_graph(&snapshot, "gm-req", Direction::Request, &mut request)
        .await
        .is_ok());
    let mut response = HookMessage::response(
        200,
        BTreeMap::new(),
        b"abc".to_vec(),
        "GET",
        "http://a.test/",
    );
    let outcome = service
        .run_manual_graph(&snapshot, "gm-both", Direction::Response, &mut response)
        .await
        .unwrap();
    assert!(outcome.result.applied);
    assert_eq!(response.body, b"YWJj");
}

#[tokio::test]
async fn manual_run_node_failure_keeps_input_and_reports_outcome() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![codec_graph(
            "gm-bad",
            HookPoint::Manual,
            Direction::Request,
            NodeKind::Decode,
            true,
        )],
        ..Default::default()
    };
    let (_dir, service) = service_with(&config);
    let snapshot = service.config();
    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let outcome = service
        .run_manual_graph(&snapshot, "gm-bad", Direction::Request, &mut request)
        .await
        .unwrap();
    assert!(!outcome.result.applied);
    assert!(outcome
        .result
        .outcomes
        .iter()
        .any(|item| !item.ok && item.error.is_some()));
    assert_eq!(request.body, b"abc");
}

#[tokio::test]
async fn manual_run_noop_reports_ok_without_applied() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![Graph {
            id: "gm-empty".to_string(),
            name: "空图".to_string(),
            hook: HookPoint::Manual,
            direction: Direction::Both,
            enabled: true,
            nodes: vec![],
            edges: vec![],
        }],
        ..Default::default()
    };
    let (_dir, service) = service_with(&config);
    let snapshot = service.config();
    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let outcome = service
        .run_manual_graph(&snapshot, "gm-empty", Direction::Request, &mut request)
        .await
        .unwrap();
    assert!(!outcome.result.applied);
    assert!(outcome.result.outcomes.iter().all(|item| item.ok));
    assert_eq!(request.body, b"abc");
}

#[tokio::test]
async fn manual_run_emits_no_events() {
    let config = PipelineConfig {
        enabled: true,
        graphs: vec![codec_graph(
            "gm",
            HookPoint::Manual,
            Direction::Request,
            NodeKind::Encode,
            true,
        )],
        ..Default::default()
    };
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("pipeline.yaml");
    std::fs::write(&user, serde_yaml::to_string(&config).unwrap()).unwrap();
    let captured: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let sink: Arc<Mutex<Vec<String>>> = Arc::clone(&captured);
    let emit: crate::events::EventSink = Arc::new(move |event, _payload| {
        sink.lock().unwrap().push(event.to_string());
    });
    let service = PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        dir.path().join("cache"),
        None,
    )
    .with_emitter(emit);
    service.set_trace_enabled(true);
    let snapshot = service.config();
    let mut request =
        HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    let outcome = service
        .run_manual_graph(&snapshot, "gm", Direction::Request, &mut request)
        .await
        .unwrap();
    assert!(outcome.result.applied);
    assert!(captured.lock().unwrap().is_empty());
}
