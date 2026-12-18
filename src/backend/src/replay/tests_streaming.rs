use super::*;
use crate::db::{Db, RequestInsert};
use serde_json::json;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

#[tokio::test]
async fn streaming_replay_emits_chunks_and_persists_history() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();

    let server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = server.local_addr().unwrap().port();
    let origin = tokio::spawn(async move {
        let (mut socket, _) = server.accept().await.unwrap();
        let mut buffer = [0u8; 2048];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n7\r\nevent1\n\r\n",
            )
            .await
            .unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        let _ = socket.write_all(b"7\r\nevent2\n\r\n0\r\n\r\n").await;
    });

    db.insert_request(RequestInsert {
        project_id: 1,
        method: "GET".to_string(),
        url: format!("http://127.0.0.1:{port}/stream"),
        host: "127.0.0.1".to_string(),
        path: "/stream".to_string(),
        query: None,
        headers: HashMap::new(),
        body: Vec::new(),
        content_type: None,
        timestamp: "2026-11-08T12:00:00.000Z".to_string(),
        port: port as i64,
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

    let events = Arc::new(std::sync::Mutex::new(
        Vec::<(String, serde_json::Value)>::new(),
    ));
    let recorded = Arc::clone(&events);
    let emit: crate::events::EventSink = Arc::new(move |event: &'static str, payload| {
        recorded.lock().unwrap().push((event.to_string(), payload));
    });
    let plugins = Arc::new(
        crate::plugin::PluginRuntime::new(&temp.path().join("config"), emit.clone()).unwrap(),
    );
    let traffic = Arc::new(crate::traffic::TrafficService::load(
        temp.path().join("traffic.yaml"),
    ));
    let network = Arc::new(
        crate::network::NetworkState::new(
            crate::network::NetworkConfigStore::load(
                temp.path().join("config").join("network.yaml"),
            ),
            emit.clone(),
        )
        .unwrap(),
    );
    let mut http_section = network.store().snapshot().http;
    http_section.streaming.rules = vec![crate::network::settings::StreamingRule {
        prefix: format!("http://127.0.0.1:{port}/stream"),
        include_subdomains: false,
        ..Default::default()
    }];
    network.store().update_http(http_section).unwrap();
    network.refresh_runtime().unwrap();
    let service = ReplayService::new(
        db.clone(),
        plugins,
        traffic,
        Arc::clone(&network),
        Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            temp.path().join("environment-script-cache"),
            None,
        )),
        Arc::new(crate::pipeline::PipelineService::new(
            None,
            std::env::temp_dir().join("dingdong-pipeline-test-cache"),
            None,
        )),
        emit,
    );

    let result = service
        .replay(json!({
            "method": "GET",
            "url": format!("http://127.0.0.1:{port}/stream"),
            "headers": {},
            "body": "",
            "original_request_id": 1,
        }))
        .await
        .unwrap();
    assert_eq!(result["streaming"], true);
    assert_eq!(result["statusCode"], 200);

    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    loop {
        let names = events.lock().unwrap().clone();
        if names
            .iter()
            .any(|(event, _)| event == crate::events::REPLAY_STREAM_END)
        {
            assert!(names
                .iter()
                .any(|(event, _)| event == crate::events::REPLAY_STREAM_CHUNK));
            break;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "stream end event timeout"
        );
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
    // 入库在 end 事件之后异步完成，轮询等待。
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    loop {
        let history = service.history(10, 0).await.unwrap();
        if !history.is_empty() {
            assert_eq!(history[0].status_code, 200);
            break;
        }
        assert!(std::time::Instant::now() < deadline, "history timeout");
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
    origin.await.unwrap();
}

#[tokio::test]
async fn streaming_replay_open_ended_idle_timeout_truncates() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let server = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = server.local_addr().unwrap().port();
    tokio::spawn(async move {
        let (mut socket, _) = server.accept().await.unwrap();
        let mut buffer = [0u8; 2048];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n7\r\nevent1\n\r\n",
            )
            .await
            .unwrap();
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        let _ = socket.write_all(b"7\r\nevent2\n\r\n0\r\n\r\n").await;
    });
    let events = Arc::new(std::sync::Mutex::new(
        Vec::<(String, serde_json::Value)>::new(),
    ));
    let recorded = Arc::clone(&events);
    let emit: crate::events::EventSink = Arc::new(move |event: &'static str, payload| {
        recorded.lock().unwrap().push((event.to_string(), payload));
    });
    let plugins = Arc::new(
        crate::plugin::PluginRuntime::new(&temp.path().join("config"), emit.clone()).unwrap(),
    );
    let traffic = Arc::new(crate::traffic::TrafficService::load(
        temp.path().join("traffic.yaml"),
    ));
    let network = Arc::new(
        crate::network::NetworkState::new(
            crate::network::NetworkConfigStore::load(
                temp.path().join("config").join("network.yaml"),
            ),
            emit.clone(),
        )
        .unwrap(),
    );
    let mut http_section = network.store().snapshot().http;
    http_section.streaming.rules = vec![crate::network::settings::StreamingRule {
        prefix: format!("http://127.0.0.1:{port}/stream"),
        include_subdomains: false,
        ..Default::default()
    }];
    network.store().update_http(http_section).unwrap();
    let mut connections = network.store().snapshot().connections;
    connections.timeouts.open_ended = 1;
    network.store().update_connections(connections).unwrap();
    network.refresh_runtime().unwrap();
    let service = ReplayService::new(
        db,
        plugins,
        traffic,
        Arc::clone(&network),
        Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            temp.path().join("environment-script-cache"),
            None,
        )),
        Arc::new(crate::pipeline::PipelineService::new(
            None,
            std::env::temp_dir().join("dingdong-pipeline-test-cache"),
            None,
        )),
        emit,
    );
    let started = std::time::Instant::now();
    let result = service
        .replay(json!({
            "method": "GET",
            "url": format!("http://127.0.0.1:{port}/stream"),
            "headers": {},
            "body": "",
            "original_request_id": 1,
        }))
        .await
        .unwrap();
    assert_eq!(result["streaming"], true);
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    loop {
        let captured = events.lock().unwrap().clone();
        if let Some((_, payload)) = captured
            .iter()
            .find(|(event, _)| event == crate::events::REPLAY_STREAM_END)
        {
            assert_eq!(payload["truncated"], true);
            assert!(
                started.elapsed() < std::time::Duration::from_millis(2500),
                "idle timeout should end stream early"
            );
            break;
        }
        assert!(std::time::Instant::now() < deadline, "stream end timeout");
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
}
