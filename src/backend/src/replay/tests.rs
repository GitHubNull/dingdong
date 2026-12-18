use super::*;
use crate::db::{Db, RequestInsert};
use crate::replay::parse::replay_body_bytes;
use serde_json::json;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

fn test_plugins(root: &std::path::Path) -> Arc<crate::plugin::PluginRuntime> {
    let sink: crate::events::EventSink = Arc::new(|_: &'static str, _: serde_json::Value| {});
    Arc::new(crate::plugin::PluginRuntime::new(&root.join("config"), sink).unwrap())
}

fn test_network(root: &std::path::Path) -> Arc<crate::network::NetworkState> {
    let store = crate::network::NetworkConfigStore::load(root.join("config").join("network.yaml"));
    let sink = Arc::new(|_: &'static str, _: serde_json::Value| {});
    Arc::new(crate::network::NetworkState::new(store, sink).unwrap())
}

fn test_service(root: &std::path::Path, db: Db) -> ReplayService {
    ReplayService::new(
        db,
        test_plugins(root),
        Arc::new(crate::traffic::TrafficService::load(
            root.join("traffic.yaml"),
        )),
        test_network(root),
        Arc::new(crate::scope::ScopeStore::load(
            root.join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            root.join("environment-script-cache"),
            None,
        )),
        Arc::new(crate::pipeline::PipelineService::new(
            None,
            std::env::temp_dir().join("dingdong-pipeline-test-cache"),
            None,
        )),
        Arc::new(|_: &'static str, _: serde_json::Value| {}),
    )
}

#[test]
fn decodes_base64_replay_body() {
    assert_eq!(
        replay_body_bytes(&json!({ "body_base64": "AAH/AQ==" })).unwrap(),
        vec![0, 1, 255, 1]
    );
    assert_eq!(
        replay_body_bytes(&json!({ "body": "hello" })).unwrap(),
        b"hello".to_vec()
    );
    assert!(replay_body_bytes(&json!({ "body_base64": "not base64!" })).is_err());
}

#[tokio::test]
async fn replays_and_persists_history() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut buffer = [0u8; 2048];
        let _ = socket.read(&mut buffer).await;
        let _ = socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 5\r\n\r\nhello",
            )
            .await;
    });

    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    db.insert_request(RequestInsert {
        project_id: 1,
        method: "GET".to_string(),
        url: "http://example.com/".to_string(),
        host: "example.com".to_string(),
        path: "/".to_string(),
        query: None,
        headers: HashMap::new(),
        body: Vec::new(),
        content_type: None,
        timestamp: "2026-10-25T12:00:00.000Z".to_string(),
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
    .unwrap();

    let service = test_service(temp.path(), db.clone());
    let result = service
        .replay(json!({
            "method": "GET",
            "url": format!("http://{address}/hello"),
            "headers": {},
            "body": "",
            "original_request_id": 1,
        }))
        .await
        .unwrap();
    assert_eq!(result["response"]["statusCode"], 200);
    assert_eq!(result["response"]["body"], "aGVsbG8=");

    let history = service.history(10, 0).await.unwrap();
    assert_eq!(history.len(), 1);
    assert_eq!(history[0].status_code, 200);
    assert!(history[0].success);

    server.await.unwrap();
}

#[tokio::test]
async fn follows_refresh_header_redirect() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let final_server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let final_port = final_server.local_addr().unwrap().port();
    let final_task = tokio::spawn(async move {
        let (mut socket, _) = final_server.accept().await.unwrap();
        let mut buffer = [0u8; 1024];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\ndone")
            .await
            .unwrap();
    });

    let redirect_server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let redirect_port = redirect_server.local_addr().unwrap().port();
    let redirect_task = tokio::spawn(async move {
        let (mut socket, _) = redirect_server.accept().await.unwrap();
        let mut buffer = [0u8; 1024];
        let _ = socket.read(&mut buffer).await;
        let response = format!(
            "HTTP/1.1 200 OK\r\nRefresh: 0; url=http://127.0.0.1:{final_port}/final\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        );
        socket.write_all(response.as_bytes()).await.unwrap();
    });

    let service = test_service(temp.path(), db);
    let result = service
        .replay(json!({
            "method": "GET",
            "url": format!("http://127.0.0.1:{redirect_port}/start"),
            "headers": {},
            "body": "",
            "original_request_id": 1,
        }))
        .await
        .unwrap();
    assert_eq!(result["response"]["statusCode"], 200);
    assert_eq!(result["response"]["body"], "ZG9uZQ==");
    redirect_task.await.unwrap();
    final_task.await.unwrap();
}

#[tokio::test]
async fn replay_response_runs_post_receive_then_pre_display() {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;

    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let yaml = r#"version: 1
enabled: true
graphs:
  - id: g-recv
    name: 接收后 Base64 解码
    hook: postReceive
    direction: response
    enabled: true
    nodes:
      - id: n1
        kind: decode
        name: Base64
        enabled: true
        params: { codec: base64, target: { location: body } }
    edges: []
  - id: g-disp
    name: 显示前 AES 解密
    hook: preDisplay
    direction: response
    enabled: true
    nodes:
      - id: n1
        kind: decrypt
        name: AES
        enabled: true
        params:
          algorithm: aes-128-cbc
          key: "30313233343536373839616263646566"
          keyEncoding: hex
          iv: "30313233343536373839616263646566"
          ivEncoding: hex
          inputEncoding: raw
          target: { location: body }
    edges: []
"#;
    let user = temp.path().join("config").join("pipeline.yaml");
    std::fs::create_dir_all(user.parent().unwrap()).unwrap();
    std::fs::write(&user, yaml).unwrap();
    let pipeline = Arc::new(crate::pipeline::PipelineService::new(
        Some(crate::pipeline::PipelineStore::new(&user, None)),
        temp.path().join("pipeline-script-cache"),
        None,
    ));
    let service = ReplayService::new(
        db,
        test_plugins(temp.path()),
        Arc::new(crate::traffic::TrafficService::load(
            temp.path().join("traffic.yaml"),
        )),
        test_network(temp.path()),
        Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            temp.path().join("environment-script-cache"),
            None,
        )),
        pipeline,
        Arc::new(|_: &'static str, _: serde_json::Value| {}),
    );

    let cipher = crate::pipeline::crypto_sym::sym_encrypt(
        crate::pipeline::crypto_sym::SymAlgorithm::Aes128Cbc,
        b"0123456789abcdef",
        b"0123456789abcdef",
        "重放链式明文".as_bytes(),
    )
    .unwrap();
    let wire_body = STANDARD.encode(&cipher);
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = listener.local_addr().unwrap();
    let expected = wire_body.clone();
    let server = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut buffer = [0u8; 2048];
        let _ = socket.read(&mut buffer).await;
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            expected.len(),
            expected
        );
        socket.write_all(response.as_bytes()).await.unwrap();
    });

    let result = service
        .replay(json!({
            "method": "GET",
            "url": format!("http://{address}/enc"),
            "headers": {},
            "body": "",
        }))
        .await
        .unwrap();
    server.await.unwrap();
    assert_eq!(
        STANDARD
            .decode(result["response"]["body"].as_str().unwrap())
            .unwrap(),
        "重放链式明文".as_bytes()
    );
}
