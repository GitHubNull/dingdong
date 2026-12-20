use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::*;
use crate::db::{Db, RequestInsert};
use crate::pipeline::model::{Direction, Graph, HookPoint, Node, NodeKind, PipelineConfig};
use crate::pipeline::{PipelineService, PipelineStore};

pub(super) fn encode_graph(
    id: &str,
    name: &str,
    hook: HookPoint,
    direction: Direction,
    enabled: bool,
) -> Graph {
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

pub(super) fn pipeline_service(
    root: &Path,
    graphs: Vec<Graph>,
    enabled: bool,
) -> Arc<PipelineService> {
    let config = PipelineConfig {
        enabled,
        graphs,
        ..Default::default()
    };
    let path = root.join("pipeline.yaml");
    std::fs::write(&path, serde_yaml::to_string(&config).unwrap()).unwrap();
    Arc::new(PipelineService::new(
        Some(PipelineStore::new(&path, None)),
        root.join("pipeline-cache"),
        None,
    ))
}

pub(super) fn test_service(root: &Path, db: Db, pipeline: Arc<PipelineService>) -> ReplayService {
    ReplayService::new(
        db,
        Arc::new(
            crate::plugin::PluginRuntime::new(
                &root.join("config"),
                Arc::new(|_: &'static str, _: Value| {}),
            )
            .unwrap(),
        ),
        Arc::new(crate::traffic::TrafficService::load(
            root.join("traffic.yaml"),
        )),
        Arc::new(
            crate::network::NetworkState::new(
                crate::network::NetworkConfigStore::load(root.join("config").join("network.yaml")),
                Arc::new(|_: &'static str, _: Value| {}),
            )
            .unwrap(),
        ),
        Arc::new(crate::scope::ScopeStore::load(
            root.join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            root.join("environment-script-cache"),
            None,
        )),
        pipeline,
        Arc::new(|_: &'static str, _: Value| {}),
    )
}

pub(super) async fn insert_dummy_request(db: &Db) -> i64 {
    db.insert_request(RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: "http://example.test/".to_string(),
        host: "example.test".to_string(),
        path: "/".to_string(),
        query: None,
        headers: HashMap::new(),
        body: Vec::new(),
        content_type: None,
        timestamp: "2026-12-20T00:00:00.000Z".to_string(),
        port: 80,
        ip_address: None,
        is_tls: false,
        has_params: false,
        has_body_params: false,
        listen_port: None,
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

pub(super) async fn read_http_request(socket: &mut tokio::net::TcpStream) -> String {
    let mut buffer = Vec::new();
    let mut temp = [0u8; 1024];
    loop {
        let read = match socket.read(&mut temp).await {
            Ok(0) | Err(_) => break,
            Ok(read) => read,
        };
        buffer.extend_from_slice(&temp[..read]);
        if let Some(pos) = buffer.windows(4).position(|window| window == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&buffer[..pos]).to_ascii_lowercase();
            let length = head
                .lines()
                .find_map(|line| {
                    line.strip_prefix("content-length:")
                        .and_then(|value| value.trim().parse::<usize>().ok())
                })
                .unwrap_or(0);
            if buffer.len() >= pos + 4 + length {
                break;
            }
        }
    }
    String::from_utf8_lossy(&buffer).to_string()
}

pub(super) fn body_of(raw: &str) -> &str {
    raw.split_once("\r\n\r\n")
        .map(|(_, body)| body)
        .unwrap_or("")
}

pub(super) async fn replay_rows(db: &Db) -> i64 {
    db.read(|connection| {
        connection
            .query_row(
                "SELECT COUNT(*) FROM requests WHERE source = 'replay'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())
    })
    .await
    .unwrap()
}

#[tokio::test]
async fn bound_replay_encrypts_once_and_skips_passive_pre_send() {
    let server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = server.local_addr().unwrap();
    let origin = tokio::spawn(async move {
        let (mut socket, _) = server.accept().await.unwrap();
        let raw = read_http_request(&mut socket).await;
        let _ = socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\n\r\nok",
            )
            .await;
        raw
    });
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let request_id = insert_dummy_request(&db).await;
    let pipeline = pipeline_service(
        temp.path(),
        vec![
            encode_graph(
                "g-enc",
                "手动加密",
                HookPoint::Manual,
                Direction::Request,
                true,
            ),
            encode_graph(
                "g-passive",
                "被动加密",
                HookPoint::PreSend,
                Direction::Request,
                true,
            ),
        ],
        true,
    );
    let service = test_service(temp.path(), db.clone(), pipeline);
    let result = service
        .replay(json!({
            "method": "POST",
            "url": format!("http://{address}/api"),
            "headers": {"Content-Type": "text/plain", "X-Note": "hi"},
            "body": "abc",
            "original_request_id": request_id,
            "manualPipeline": {"encryptGraphId": "g-enc", "encryptGraphName": "手动加密"}
        }))
        .await
        .unwrap();
    assert_eq!(result["response"]["statusCode"], 200);
    let raw = origin.await.unwrap();
    // 仅绑定图执行一次（"abc" -> "YWJj"）；若被动 preSend 未跳过会被二次编码成 "WVdKag=="。
    assert_eq!(body_of(&raw), "YWJj");
    let history = service.history(10, 0).await.unwrap();
    assert_eq!(history.len(), 1);
    assert_eq!(history[0].body, STANDARD.encode(b"YWJj"));
    assert!(history[0].success);
}

#[tokio::test]
async fn bound_replay_accepts_snake_key_and_both_direction() {
    let server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = server.local_addr().unwrap();
    let origin = tokio::spawn(async move {
        let (mut socket, _) = server.accept().await.unwrap();
        let raw = read_http_request(&mut socket).await;
        let _ = socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\n\r\nok",
            )
            .await;
        raw
    });
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let pipeline = pipeline_service(
        temp.path(),
        vec![encode_graph(
            "g-both",
            "双向加密",
            HookPoint::Manual,
            Direction::Both,
            true,
        )],
        false,
    );
    let service = test_service(temp.path(), db, pipeline);
    let result = service
        .replay(json!({
            "method": "POST",
            "url": format!("http://{address}/api"),
            "headers": {"Content-Type": "text/plain"},
            "body": "abc",
            "original_request_id": 1,
            "manual_pipeline": {"encryptGraphId": "g-both"}
        }))
        .await
        .unwrap();
    assert_eq!(result["response"]["statusCode"], 200);
    assert_eq!(body_of(&origin.await.unwrap()), "YWJj");
}
