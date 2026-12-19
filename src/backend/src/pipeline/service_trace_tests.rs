//! 实时轨迹（pipeline:trace）服务级集成测试。

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use serde_json::json;

use crate::events::EventSink;

use super::super::model::*;
use super::super::ports::HookMessage;
use super::super::service::PipelineService;
use super::super::store::PipelineStore;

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

#[tokio::test]
async fn live_trace_emits_throttled_payload() {
    use crate::events::PIPELINE_TRACE;

    let config = PipelineConfig {
        enabled: true,
        graphs: vec![base64_encode_graph(HookPoint::PreSend, Direction::Request)],
        ..Default::default()
    };
    let (_dir, service, events) = capture_service(&config);
    // 关闭时零事件。
    let mut message =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    service.run(HookPoint::PreSend, &mut message).await;
    assert!(events.lock().unwrap().is_empty());

    // 开启后首发推送，紧随的第二次被节流丢弃。
    service.set_trace_enabled(true);
    let mut message =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    service.run(HookPoint::PreSend, &mut message).await;
    let mut message =
        HookMessage::request("GET", "http://a.test/", BTreeMap::new(), b"abc".to_vec());
    service.run(HookPoint::PreSend, &mut message).await;
    let captured = events.lock().unwrap();
    let traces: Vec<_> = captured
        .iter()
        .filter(|(name, _)| name == PIPELINE_TRACE)
        .collect();
    assert_eq!(traces.len(), 1);
    let payload = &traces[0].1;
    assert_eq!(payload["runSeq"], json!(1));
    assert_eq!(payload["source"], json!("live"));
    assert_eq!(payload["graphId"], json!("g1"));
    assert_eq!(payload["applied"], json!(true));
    // 第二次运行被节流：仅一条轨迹，首次发射时丢弃计数尚未累计（0）。
    assert_eq!(payload["droppedRuns"], json!(0));
    assert!(payload["nodes"].as_array().unwrap().len() == 1);
    assert!(payload["edges"].as_array().unwrap().is_empty());
    // 轻量载荷：不含 body/vars/headers。
    assert!(payload.get("bodyBase64").is_none());
    assert!(payload.get("vars").is_none());
}
