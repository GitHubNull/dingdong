//! 会话自动替换的代理通道端到端：模块范围开关决定经代理的请求是否按激活会话替换字段，
//! 历史入库与上游实际收到的报文一致。

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
use crate::proxy::authority::CaAuthority;
use crate::proxy::handler::{CaptureHandler, CaptureState};
use crate::session::SessionService;

struct CaseResult {
    origin_request: String,
    response_body: String,
    stored_headers: HashMap<String, String>,
    stored_modified: bool,
}

fn write_session_config(dir: &std::path::Path, proxy_enabled: bool) {
    std::fs::create_dir_all(dir).unwrap();
    let yaml = format!(
        "version: 1\nautoReplace: true\nmodules:\n  repeater: true\n  intruder: true\n  proxy: {proxy_enabled}\n\
         sessions:\n  - id: s1\n    name: 管理员\n    enabled: true\n    active: true\n    fields:\n\
         \x20     - name: Authorization\n        value: Bearer admin\n        location: header\n"
    );
    std::fs::write(dir.join("session.yaml"), yaml).unwrap();
}

async fn spawn_echo_origin() -> (u16, tokio::task::JoinHandle<String>) {
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = origin.local_addr().unwrap().port();
    let task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let request = read_request(&mut socket).await;
        let authorization = request
            .lines()
            .find(|line| line.to_ascii_lowercase().starts_with("authorization:"))
            .and_then(|line| line.split_once(':'))
            .map(|(_, value)| value.trim().to_string())
            .unwrap_or_default();
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            authorization.len(),
            authorization
        );
        socket.write_all(response.as_bytes()).await.unwrap();
        request
    });
    (port, task)
}

async fn read_request(socket: &mut TcpStream) -> String {
    let mut buffer = vec![0u8; 8192];
    let read = socket.read(&mut buffer).await.unwrap_or(0);
    String::from_utf8_lossy(&buffer[..read]).to_string()
}

async fn run_case(proxy_enabled: bool) -> CaseResult {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let authority = CaAuthority::new(cert.ca_pem(), cert.key_pem()).unwrap();
    let (origin_port, origin_task) = spawn_echo_origin().await;

    let config_dir = temp.path().join("config");
    write_session_config(&config_dir, proxy_enabled);
    let session = Arc::new(SessionService::load_layered(
        config_dir.join("session.yaml"),
        None,
    ));

    let emit: EventSink = Arc::new(|_, _| {});
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let state = Arc::new(CaptureState {
        db: db.clone(),
        network_bridge: crate::proxy::handler::NetworkBridge::for_test(),
        emit: Arc::clone(&emit),
        cert: Arc::clone(&cert),
        intercept: Arc::new(InterceptState::without_events()),
        plugins: Arc::new(crate::plugin::PluginRuntime::new(&config_dir, emit).unwrap()),
        traffic: Arc::new(crate::traffic::TrafficService::load(
            config_dir.join("traffic.yaml"),
        )),
        mock: Arc::new(crate::mock::MockService::new(
            None,
            temp.path().join("mock-script-cache"),
        )),
        proxy_auto: crate::proxy_auto::ProxyAutoState::ephemeral(),
        authz: None,
        scope: Arc::new(crate::scope::ScopeStore::load(
            config_dir.join("scope.yaml"),
        )),
        session,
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
    let (shutdown_tx, shutdown_rx) = oneshot::channel();
    let provider = hudsucker::rustls::crypto::ring::default_provider();
    let proxy = hudsucker::Proxy::builder()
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
        .get(format!("http://127.0.0.1:{origin_port}/session"))
        .header("Authorization", "Bearer guest")
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let response_body = response.text().await.unwrap();
    let origin_request = origin_task.await.unwrap();

    let mut stored = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(detail) = db.get_request(row.id).await.unwrap() {
                stored = Some(detail);
                break;
            }
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    let detail = stored.expect("captured session request");

    let _ = shutdown_tx.send(());
    let _ = tokio::time::timeout(Duration::from_secs(3), proxy_task).await;

    CaseResult {
        origin_request,
        response_body,
        stored_headers: detail.request.headers,
        stored_modified: detail.request.is_modified,
    }
}

#[tokio::test]
async fn session_proxy_channel_is_off_by_default() {
    let case = run_case(false).await;
    assert!(case
        .origin_request
        .to_ascii_lowercase()
        .contains("authorization: bearer guest"));
    assert_eq!(case.response_body, "Bearer guest");
    assert_eq!(
        case.stored_headers.get("authorization").map(String::as_str),
        Some("Bearer guest")
    );
    assert!(!case.stored_modified);
}

#[tokio::test]
async fn session_proxy_channel_replaces_when_enabled() {
    let case = run_case(true).await;
    assert!(case
        .origin_request
        .to_ascii_lowercase()
        .contains("authorization: bearer admin"));
    assert_eq!(case.response_body, "Bearer admin");
    assert_eq!(
        case.stored_headers.get("authorization").map(String::as_str),
        Some("Bearer admin")
    );
    assert!(case.stored_modified);
}
