use std::net::IpAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::Proxy;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
use crate::proxy::config::{ListenerConfig, ListenerInput, ProxyConfigStore};
use crate::proxy::manager::ProxyManager;
use crate::traffic::TrafficService;

use crate::plugin::PluginRuntime;
use crate::proxy::authority::CaAuthority;
use crate::proxy::handler::{CaptureHandler, CaptureState};

fn localhost() -> IpAddr {
    "127.0.0.1".parse().unwrap()
}

fn test_plugins(temp: &TempDir) -> Arc<PluginRuntime> {
    let sink: EventSink = Arc::new(|_, _| {});
    Arc::new(PluginRuntime::new(&temp.path().join("config"), sink).unwrap())
}

fn test_manager(temp: &TempDir) -> ProxyManager {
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
    let network = Arc::new(
        crate::network::NetworkState::new(
            crate::network::NetworkConfigStore::load(
                temp.path().join("config").join("network.yaml"),
            ),
            emit.clone(),
        )
        .unwrap(),
    );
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

fn test_traffic(temp: &TempDir) -> Arc<TrafficService> {
    Arc::new(TrafficService::load(
        temp.path().join("config").join("traffic.yaml"),
    ))
}

async fn free_port() -> u16 {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = listener.local_addr().unwrap().port();
    drop(listener);
    port
}

#[tokio::test]
async fn captures_http_request_and_response_into_database() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let authority = CaAuthority::new(cert.ca_pem(), cert.key_pem()).unwrap();

    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 9\r\nConnection: close\r\n\r\nproxy-e2e",
            )
            .await
            .unwrap();
    });

    let events = Arc::new(Mutex::new(Vec::<String>::new()));
    let recorded = Arc::clone(&events);
    let emit = Arc::new(move |event: &'static str, _payload: serde_json::Value| {
        recorded.lock().unwrap().push(event.to_string());
    });

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let traffic = test_traffic(&temp);
    let mut traffic_config = traffic.config();
    traffic_config.filter.status_expression = "200-299".to_string();
    traffic.save_config(traffic_config).unwrap();
    let state = Arc::new(CaptureState {
        db: db.clone(),
        network_bridge: crate::proxy::handler::NetworkBridge::for_test(),
        emit,
        cert: Arc::clone(&cert),
        intercept: Arc::new(InterceptState::without_events()),
        plugins: test_plugins(&temp),
        traffic,
        mock: Arc::new(crate::mock::MockService::new(
            None,
            temp.path().join("mock-script-cache"),
        )),
        proxy_auto: crate::proxy_auto::ProxyAutoState::ephemeral(),
        authz: None,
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
        proxy_port,
        ws_sessions: crate::proxy::ws_handler::WsSessionRegistry::new(),
        ws_intercept_wait: crate::proxy::ws_handler::DEFAULT_WS_INTERCEPT_WAIT,
    });
    let (shutdown_tx, shutdown_rx) = tokio::sync::oneshot::channel();
    let provider = hudsucker::rustls::crypto::ring::default_provider();
    let proxy = Proxy::builder()
        .with_listener(listener)
        .with_ca(authority)
        .with_rustls_connector(provider)
        .with_http_handler(CaptureHandler::new(state))
        .with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        })
        .build()
        .unwrap();
    let proxy_task = tokio::spawn(async move {
        let _ = proxy.start().await;
    });

    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(reqwest::Proxy::http(format!("http://127.0.0.1:{proxy_port}")).unwrap())
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/e2e?x=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    assert_eq!(response.text().await.unwrap(), "proxy-e2e");
    origin_task.await.unwrap();

    let mut captured = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(detail) = db.get_request(row.id).await.unwrap() {
                if detail.response.is_some() {
                    captured = Some(detail);
                    break;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    let detail = captured.expect("captured request with response");
    assert_eq!(detail.request.method, "GET");
    assert_eq!(detail.request.source, "proxy");
    assert!(
        detail.request.logger_captured,
        "response-dependent filter should promote the entry"
    );
    assert!(detail.request.url.contains("/e2e?x=1"));
    assert_eq!(detail.request.host, "127.0.0.1");
    assert_eq!(detail.request.path, "/e2e");
    assert_eq!(detail.request.query, "x=1");
    assert!(detail.request.body.is_empty());

    let response = detail.response.unwrap();
    assert_eq!(response.status_code, 200);
    assert_eq!(response.content_type, "text/plain");
    assert_eq!(STANDARD.decode(response.body).unwrap(), b"proxy-e2e");

    for _ in 0..100 {
        if events
            .lock()
            .unwrap()
            .contains(&"traffic:entryPromoted".to_string())
        {
            break;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    let names = events.lock().unwrap().clone();
    assert!(names.contains(&"request:captured".to_string()));
    assert!(names.contains(&"response:captured".to_string()));
    assert!(names.contains(&"traffic:entryPromoted".to_string()));

    let _ = shutdown_tx.send(());
    let _ = tokio::time::timeout(Duration::from_secs(3), proxy_task).await;
    assert_eq!(db.request_count().await.unwrap(), 1);
}

#[tokio::test]
async fn starts_multiple_listeners_with_landing_page_per_port() {
    let temp = tempfile::tempdir().unwrap();
    let manager = test_manager(&temp);
    let status = manager
        .start_for_test(vec![
            ListenerConfig {
                host: localhost(),
                port: 0,
            },
            ListenerConfig {
                host: localhost(),
                port: 0,
            },
        ])
        .await
        .unwrap();

    assert_eq!(status.listeners.len(), 2);
    assert_ne!(status.listeners[0].port, status.listeners[1].port);
    assert_eq!(status.port, status.listeners[0].port);

    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();
    for listener in &status.listeners {
        let body = client
            .get(format!("http://127.0.0.1:{}/", listener.port))
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap();
        assert!(
            body.contains(&format!("代理端口：{}", listener.port)),
            "landing page should report its own port: {body}"
        );
    }

    manager.stop().await.unwrap();
    let stopped = manager.status().await;
    assert!(!stopped.running);
    assert_eq!(stopped.port, 0);
}

#[tokio::test]
async fn binding_failure_releases_earlier_listeners() {
    let temp = tempfile::tempdir().unwrap();
    let manager = test_manager(&temp);
    let first = free_port().await;
    let occupied_listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let occupied = occupied_listener.local_addr().unwrap().port();

    let result = manager
        .start_for_test(vec![
            ListenerConfig {
                host: localhost(),
                port: first,
            },
            ListenerConfig {
                host: localhost(),
                port: occupied,
            },
        ])
        .await;

    assert!(result.is_err());
    assert!(!manager.status().await.running);
    assert!(
        TcpListener::bind(("127.0.0.1", first)).await.is_ok(),
        "earlier listener should have been released"
    );
    drop(occupied_listener);
}

#[tokio::test]
async fn saving_config_while_stopped_persists_without_starting() {
    let temp = tempfile::tempdir().unwrap();
    let manager = test_manager(&temp);

    let (status, restarted) = manager
        .save_listeners(vec![ListenerInput {
            host: "127.0.0.1".to_string(),
            port: 8899,
        }])
        .await
        .unwrap();

    assert!(!status.running);
    assert!(!restarted);
    assert_eq!(status.listeners.len(), 1);
    assert_eq!(status.listeners[0].port, 8899);
    assert!(!status.listeners[0].running);
    assert_eq!(manager.config().listeners[0].port, 8899);
}

#[tokio::test]
async fn saving_running_config_rolls_back_when_new_port_is_taken() {
    let temp = tempfile::tempdir().unwrap();
    let manager = test_manager(&temp);
    let first = free_port().await;
    manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: first,
        }])
        .await
        .unwrap();

    let occupied_listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let occupied = occupied_listener.local_addr().unwrap().port();
    let result = manager
        .save_listeners(vec![ListenerInput {
            host: "127.0.0.1".to_string(),
            port: occupied as u32,
        }])
        .await;

    assert!(result.is_err());
    let status = manager.status().await;
    assert!(status.running);
    assert_eq!(status.listeners.len(), 1);
    assert_eq!(status.listeners[0].port, first);
    assert_eq!(manager.config().listeners[0].port, 8888);
    drop(occupied_listener);
    manager.stop().await.unwrap();
}

#[tokio::test]
async fn start_single_keeps_saved_config_untouched() {
    let temp = tempfile::tempdir().unwrap();
    let manager = test_manager(&temp);

    let status = manager.start_single(0).await.unwrap();
    assert_eq!(status.listeners.len(), 1);
    assert_eq!(status.listeners[0].host, "0.0.0.0");
    assert!(status.port > 0);
    assert_eq!(manager.config().listeners[0].display(), "0.0.0.0:8888");

    manager.stop().await.unwrap();
}
