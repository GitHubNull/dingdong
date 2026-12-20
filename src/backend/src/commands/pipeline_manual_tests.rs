use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};

use super::{parse_request_id, run_manual, PipelineManualRunInput};
use crate::db::{Db, RequestInsert, ResponseInsert};
use crate::pipeline::model::{Direction, Graph, HookPoint, Node, NodeKind, PipelineConfig};
use crate::pipeline::{PipelineService, PipelineStore};

fn codec_graph(id: &str, direction: Direction, kind: NodeKind) -> Graph {
    let mut params = serde_json::Map::new();
    params.insert("codec".to_string(), json!("base64"));
    params.insert("target".to_string(), json!({"location": "body"}));
    Graph {
        id: id.to_string(),
        name: format!("图-{id}"),
        hook: HookPoint::Manual,
        direction,
        enabled: true,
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

fn service_with(graphs: Vec<Graph>) -> (tempfile::TempDir, PipelineService) {
    let config = PipelineConfig {
        enabled: false,
        graphs,
        ..Default::default()
    };
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pipeline.yaml");
    std::fs::write(&path, serde_yaml::to_string(&config).unwrap()).unwrap();
    let service = PipelineService::new(
        Some(PipelineStore::new(&path, None)),
        dir.path().join("cache"),
        None,
    );
    (dir, service)
}

async fn insert_request(db: &Db, body: &[u8]) -> i64 {
    let mut headers = HashMap::new();
    headers.insert("Content-Type".to_string(), "text/plain".to_string());
    db.insert_request(RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: "http://a.test/api/settle".to_string(),
        host: "a.test".to_string(),
        path: "/api/settle".to_string(),
        query: None,
        headers,
        body: body.to_vec(),
        content_type: Some("text/plain".to_string()),
        timestamp: "2026-12-20T00:00:00.000Z".to_string(),
        port: 80,
        listen_port: None,
        ip_address: None,
        is_tls: false,
        has_params: false,
        has_body_params: false,
        is_modified: false,
        file_extension: None,
        user_agent: None,
        referrer: None,
        start_time: None,
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured: false,
    })
    .await
    .unwrap()
    .0
}

async fn insert_response(db: &Db, request_id: i64, status_code: i64, body: &[u8]) {
    let mut headers = HashMap::new();
    headers.insert("Content-Type".to_string(), "application/json".to_string());
    db.insert_response(ResponseInsert {
        request_id,
        status_code,
        status: "OK".to_string(),
        headers,
        body: body.to_vec(),
        content_type: Some("application/json".to_string()),
        size: body.len() as i64,
        duration: 5,
        timestamp: "2026-12-20T00:00:01.000Z".to_string(),
        promote_logger: false,
    })
    .await
    .unwrap();
}

fn input(request_id: Value, side: &str, graph_id: &str) -> PipelineManualRunInput {
    PipelineManualRunInput {
        request_id,
        side: side.to_string(),
        graph_id: graph_id.to_string(),
    }
}

#[test]
fn request_id_accepts_number_and_digits_only() {
    assert_eq!(parse_request_id(&json!(12)).unwrap(), 12);
    assert_eq!(parse_request_id(&json!(" 12 ")).unwrap(), 12);
    for bad in [
        json!("abc"),
        json!("-3"),
        json!("1.5"),
        json!(""),
        json!(0),
        json!(-1),
        json!(1.5),
        json!(null),
        json!([]),
    ] {
        assert!(parse_request_id(&bad).is_err(), "应拒绝 {bad}");
    }
}

#[tokio::test]
async fn manual_run_request_uses_db_snapshot_and_validates_input() {
    let (dir, service) = service_with(vec![codec_graph(
        "gm-req",
        Direction::Request,
        NodeKind::Encode,
    )]);
    let _keep = dir;
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let request_id = insert_request(&db, b"abc").await;
    let result = run_manual(&db, &service, input(json!(request_id), "request", "gm-req"))
        .await
        .unwrap();
    assert_eq!(result.request_id, request_id);
    assert_eq!(result.side, "request");
    assert_eq!(result.graph_id, "gm-req");
    assert_eq!(result.graph_name, "图-gm-req");
    assert!(result.ok);
    assert!(result.applied);
    assert!(result.error.is_none());
    assert_eq!(result.direction, "request");
    assert_eq!(result.method, "POST");
    assert_eq!(result.url, "http://a.test/api/settle");
    assert_eq!(result.status_code, 0);
    assert_eq!(
        result.headers.get("Content-Type").map(String::as_str),
        Some("text/plain")
    );
    // 处理后的 body 为 base64("abc") = "YWJj"，DTO 再整体 base64。
    assert_eq!(result.body_base64, STANDARD.encode(b"YWJj"));
    assert_eq!(result.outcomes.len(), 1);
    assert!(result.outcomes[0].ok);

    // 纯数字字符串同样接受。
    let by_string = run_manual(
        &db,
        &service,
        input(json!(request_id.to_string()), "request", "gm-req"),
    )
    .await
    .unwrap();
    assert_eq!(by_string.request_id, request_id);

    // 未知侧 / 缺请求 / 缺图 / 方向不符均报错。
    assert!(
        run_manual(&db, &service, input(json!(request_id), "both", "gm-req"))
            .await
            .is_err()
    );
    let missing = run_manual(&db, &service, input(json!(9999), "request", "gm-req"))
        .await
        .unwrap_err();
    assert!(missing.contains("不存在"), "{missing}");
    let ghost = run_manual(&db, &service, input(json!(request_id), "request", "ghost"))
        .await
        .unwrap_err();
    assert!(ghost.contains("不存在"), "{ghost}");
    let response_side = run_manual(
        &db,
        &service,
        input(json!(request_id), "response", "gm-req"),
    )
    .await
    .unwrap_err();
    assert!(
        response_side.contains("没有响应") || response_side.contains("方向不匹配"),
        "{response_side}"
    );
}

#[tokio::test]
async fn manual_run_response_side_uses_response_fields_and_allows_empty_body() {
    let (dir, service) = service_with(vec![
        codec_graph("gm-resp", Direction::Response, NodeKind::Encode),
        codec_graph("gm-req", Direction::Request, NodeKind::Decode),
    ]);
    let _keep = dir;
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let request_id = insert_request(&db, b"abc").await;
    insert_response(&db, request_id, 201, b"xyz").await;
    let result = run_manual(
        &db,
        &service,
        input(json!(request_id), "response", "gm-resp"),
    )
    .await
    .unwrap();
    assert!(result.ok);
    assert!(result.applied);
    assert_eq!(result.direction, "response");
    assert_eq!(result.status_code, 201);
    assert_eq!(result.method, "POST");
    assert_eq!(result.url, "http://a.test/api/settle");
    assert_eq!(result.body_base64, STANDARD.encode(b"eHl6"));
    assert_eq!(
        result.headers.get("Content-Type").map(String::as_str),
        Some("application/json")
    );

    // 响应存在但响应体为空：允许执行。
    let empty_id = insert_request(&db, b"abc").await;
    insert_response(&db, empty_id, 200, b"").await;
    let empty = run_manual(&db, &service, input(json!(empty_id), "response", "gm-resp"))
        .await
        .unwrap();
    assert!(empty.ok);
    assert_eq!(empty.status_code, 200);
    assert_eq!(empty.body_base64, "");

    // 节点失败：ok=false、applied=false、返回输入原样。
    let failed = run_manual(&db, &service, input(json!(request_id), "request", "gm-req"))
        .await
        .unwrap();
    assert!(!failed.ok);
    assert!(!failed.applied);
    assert!(failed.error.is_some());
    assert!(failed.outcomes.iter().any(|item| !item.ok));
    assert_eq!(failed.body_base64, STANDARD.encode(b"abc"));
}
