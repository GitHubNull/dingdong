//! HTTP 行为端到端测试：流式响应直通、Remove 100 Continue headers。

use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
use crate::network::settings::NetworkSettings;
use crate::proxy::config::{ListenerConfig, ProxyConfigStore};
use crate::proxy::manager::ProxyManager;
use crate::traffic::TrafficService;

fn localhost() -> IpAddr {
    "127.0.0.1".parse().unwrap()
}

fn test_plugins(temp: &TempDir) -> Arc<crate::plugin::PluginRuntime> {
    let sink: EventSink = Arc::new(|_, _| {});
    Arc::new(crate::plugin::PluginRuntime::new(&temp.path().join("config"), sink).unwrap())
}

pub(super) fn test_manager_with_settings(
    temp: &TempDir,
    mutate: impl FnOnce(&mut NetworkSettings),
) -> ProxyManager {
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let intercept = Arc::new(InterceptState::without_events());
    let emit: EventSink = Arc::new(|_, _| {});
    let config = Arc::new(ProxyConfigStore::load(
        temp.path().join("config").join("proxy.yaml"),
    ));
    let traffic = Arc::new(TrafficService::load(
        temp.path().join("config").join("traffic.yaml"),
    ));
    let store =
        crate::network::NetworkConfigStore::load(temp.path().join("config").join("network.yaml"));
    let mut settings = store.snapshot();
    mutate(&mut settings);
    store
        .update_connections(settings.connections.clone())
        .unwrap();
    store.update_http(settings.http.clone()).unwrap();
    let network = Arc::new(crate::network::NetworkState::new(store, emit.clone()).unwrap());
    ProxyManager::new(crate::proxy::ProxyManagerDeps {
        db,
        cert,
        emit,
        intercept,
        plugins: test_plugins(temp),
        traffic,
        network,
        scope: Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("config").join("scope.yaml"),
        )),
        session: Arc::new(crate::session::SessionService::new(None)),
        environment: Arc::new(crate::environment::EnvironmentService::new(
            None,
            temp.path().join("environment-script-cache"),
            None,
        )),
        pipeline: Arc::new(crate::pipeline::PipelineService::new(
            None,
            temp.path().join("pipeline-script-cache"),
            None,
        )),
        mock: Arc::new(crate::mock::MockService::new(
            None,
            temp.path().join("config").join("mock-script-cache"),
        )),
        proxy_auto: crate::proxy_auto::ProxyAutoState::ephemeral(),
        authz: None,
        config,
    })
}

fn proxy_client(port: u16) -> reqwest::Client {
    let proxy = reqwest::Proxy::all(format!("http://127.0.0.1:{port}")).unwrap();
    reqwest::Client::builder()
        .no_proxy()
        .proxy(proxy)
        .build()
        .unwrap()
}

#[tokio::test]
async fn streaming_response_passes_through_without_buffering() {
    let temp = tempfile::tempdir().unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n",
            )
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_secs(2)).await;
        let _ = socket.write_all(b"6\r\nevent2\r\n0\r\n\r\n").await;
        let _ = socket.shutdown().await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = false;
        settings.http.streaming.rules = vec![crate::network::settings::StreamingRule {
            prefix: format!("http://127.0.0.1:{origin_port}/stream"),
            include_subdomains: false,
            ..Default::default()
        }];
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let started = Instant::now();
    let mut response = client
        .get(format!("http://127.0.0.1:{origin_port}/stream"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status().as_u16(), 200);
    let first = response.chunk().await.unwrap().unwrap();
    let first_at = started.elapsed();
    assert!(
        first_at < Duration::from_millis(1500),
        "first chunk at {first_at:?}"
    );
    assert!(String::from_utf8_lossy(&first).contains("event1"));
    let mut rest = Vec::new();
    while let Some(chunk) = response.chunk().await.unwrap() {
        rest.extend_from_slice(&chunk);
    }
    assert!(String::from_utf8_lossy(&rest).contains("event2"));
    manager.stop().await.unwrap();
    drop(client);
    origin_task.await.unwrap();
}

#[tokio::test]
async fn remove_100_continue_strips_expect_header() {
    let temp = tempfile::tempdir().unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let seen = Arc::new(tokio::sync::Mutex::new(String::new()));
    let seen_writer = Arc::clone(&seen);
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let read = socket.read(&mut buffer).await.unwrap();
        *seen_writer.lock().await = String::from_utf8_lossy(&buffer[..read]).to_string();
        socket
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok")
            .await
            .unwrap();
        let _ = socket.shutdown().await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.status_100.remove_expect_header = true;
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let response = client
        .post(format!("http://127.0.0.1:{origin_port}/upload"))
        .header("expect", "100-continue")
        .body("payload")
        .send()
        .await
        .unwrap();
    assert_eq!(response.status().as_u16(), 200);
    manager.stop().await.unwrap();
    drop(client);
    origin_task.await.unwrap();
    let forwarded = seen.lock().await.clone();
    assert!(!forwarded.to_ascii_lowercase().contains("expect:"));
}

#[tokio::test]
async fn streaming_open_ended_idle_timeout_ends_stream() {
    let temp = tempfile::tempdir().unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n",
            )
            .await
            .unwrap();
        // 超过 Open-ended 空闲超时后才发第二块（应被超时截断）
        tokio::time::sleep(Duration::from_secs(3)).await;
        let _ = socket.write_all(b"6\r\nevent2\r\n0\r\n\r\n").await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = false;
        settings.connections.timeouts.open_ended = 1;
        settings.http.streaming.rules = vec![crate::network::settings::StreamingRule {
            prefix: format!("http://127.0.0.1:{origin_port}/stream"),
            include_subdomains: false,
            ..Default::default()
        }];
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let started = Instant::now();
    let mut response = client
        .get(format!("http://127.0.0.1:{origin_port}/stream"))
        .send()
        .await
        .unwrap();
    let mut collected = Vec::new();
    while let Some(chunk) = response.chunk().await.unwrap() {
        collected.extend_from_slice(&chunk);
    }
    let elapsed = started.elapsed();
    assert!(
        elapsed < Duration::from_millis(2500),
        "stream should end by open-ended idle timeout, took {elapsed:?}"
    );
    let text = String::from_utf8_lossy(&collected);
    assert!(text.contains("event1"));
    assert!(
        !text.contains("event2"),
        "idle timeout should cut the stream"
    );
    manager.stop().await.unwrap();
}

#[tokio::test]
async fn streaming_response_is_stored_when_enabled() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n6\r\nevent2\r\n0\r\n\r\n",
            )
            .await
            .unwrap();
        let _ = socket.shutdown().await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = true;
        settings.http.streaming.rules = vec![crate::network::settings::StreamingRule {
            prefix: format!("http://127.0.0.1:{origin_port}/stream"),
            include_subdomains: false,
            ..Default::default()
        }];
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/stream"))
        .send()
        .await
        .unwrap();
    let body = response.text().await.unwrap();
    assert!(body.contains("event1") && body.contains("event2"));

    // 流结束后 tee 聚合经后台入库（轮询等待）
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    loop {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.iter().find(|row| row.path == "/stream") {
            if let Some(detail) = db.get_request(row.id).await.unwrap() {
                if let Some(response) = detail.response {
                    assert_eq!(response.status_code, 200);
                    // 详情 DTO 的 body 为 Base64（IPC 契约）；event1/event2 的 Base64 前缀。
                    let stored = response.body.clone();
                    assert!(
                        stored.contains("ZXZlbnQx") && stored.contains("ZXZlbnQy"),
                        "stored body should contain both streamed events (base64), got {stored}"
                    );
                    break;
                }
            }
        }
        assert!(
            std::time::Instant::now() < deadline,
            "stored streaming response timeout"
        );
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    manager.stop().await.unwrap();
}
