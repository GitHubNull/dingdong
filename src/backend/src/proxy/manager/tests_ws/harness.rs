use std::sync::{Arc, Mutex};
use std::time::Duration;

use hudsucker::futures::{SinkExt, StreamExt};
use hudsucker::tokio_tungstenite::tungstenite::Message;
use hudsucker::tokio_tungstenite::{client_async, WebSocketStream};
use hudsucker::Proxy;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinHandle;

use crate::cert::CertManager;
use crate::db::Db;
use crate::dto::{WsFrameDetailDto, WsFrameDto, WsSessionDto};
use crate::events::EventSink;
use crate::intercept::{InterceptState, InterceptView};
use crate::plugin::PluginRuntime;
use crate::proxy::handler::{CaptureHandler, CaptureState};
use crate::proxy::ws_handler::{WsCaptureHandler, WsSessionRegistry};
use crate::scope::ScopeStore;
use crate::traffic::TrafficService;

use super::origin::spawn_origin;

use crate::proxy::authority::CaAuthority;

pub type WsClient = WebSocketStream<TcpStream>;
pub type SeenHeaders = Arc<Mutex<Vec<http::HeaderMap>>>;
pub type SeenFrames = Arc<Mutex<Vec<String>>>;
pub type WsEvents = Arc<Mutex<Vec<String>>>;

pub struct WsHarness {
    _temp: TempDir,
    pub db: Db,
    pub intercept: Arc<InterceptState>,
    pub proxy_port: u16,
    pub origin_port: u16,
    pub seen_headers: SeenHeaders,
    pub seen_frames: SeenFrames,
    pub events: WsEvents,
    _proxy_task: JoinHandle<()>,
}

pub async fn start_harness(ws_intercept_wait: Duration, intercept_enabled: bool) -> WsHarness {
    start_harness_with_origin(ws_intercept_wait, intercept_enabled, None).await
}

pub(super) async fn start_harness_with_origin(
    ws_intercept_wait: Duration,
    intercept_enabled: bool,
    origin_port_override: Option<u16>,
) -> WsHarness {
    let temp = tempfile::tempdir().unwrap();
    let config_dir = temp.path().join("config");
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let authority = CaAuthority::new(cert.ca_pem(), cert.key_pem()).unwrap();
    let intercept = Arc::new(InterceptState::without_events());
    intercept.set_enabled(intercept_enabled);
    let events: WsEvents = Arc::new(Mutex::new(Vec::new()));
    let event_sink = Arc::clone(&events);
    let emit: EventSink = Arc::new(move |event, _| {
        event_sink.lock().unwrap().push(event.to_string());
    });
    let plugins = Arc::new(PluginRuntime::new(&config_dir, emit.clone()).unwrap());

    let seen_headers: SeenHeaders = Arc::new(Mutex::new(Vec::new()));
    let seen_frames: SeenFrames = Arc::new(Mutex::new(Vec::new()));
    let origin_port = match origin_port_override {
        Some(port) => port,
        None => spawn_origin(Arc::clone(&seen_headers), Arc::clone(&seen_frames)).await,
    };

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let state = Arc::new(CaptureState {
        db: db.clone(),
        network_bridge: crate::proxy::handler::NetworkBridge::for_test(),
        emit,
        cert: Arc::clone(&cert),
        intercept: Arc::clone(&intercept),
        plugins,
        traffic: Arc::new(TrafficService::load(config_dir.join("traffic.yaml"))),
        mock: Arc::new(crate::mock::MockService::new(
            None,
            temp.path().join("mock-script-cache"),
        )),
        proxy_auto: crate::proxy_auto::ProxyAutoState::ephemeral(),
        authz: None,
        scope: Arc::new(ScopeStore::load(config_dir.join("scope.yaml"))),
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
        ws_sessions: WsSessionRegistry::new(),
        ws_intercept_wait,
    });

    let provider = hudsucker::rustls::crypto::ring::default_provider();
    let tls_runtime = crate::network::tls::TlsRuntime::build(
        &crate::network::settings::NetworkSettings::default(),
    )
    .unwrap();
    let ws_connector = hudsucker::tokio_tungstenite::Connector::Rustls(tls_runtime.base_config());
    let proxy = Proxy::builder()
        .with_listener(listener)
        .with_ca(authority)
        .with_rustls_connector(provider)
        .with_http_handler(CaptureHandler::new(Arc::clone(&state)))
        .with_websocket_handler(WsCaptureHandler::new(state))
        .with_websocket_connector(ws_connector)
        .with_graceful_shutdown(std::future::pending::<()>())
        .build()
        .unwrap();
    let proxy_task = tokio::spawn(async move {
        let _ = proxy.start().await;
    });

    WsHarness {
        _temp: temp,
        db,
        intercept,
        proxy_port,
        origin_port,
        seen_headers,
        seen_frames,
        events,
        _proxy_task: proxy_task,
    }
}

pub async fn connect_via_proxy(
    harness: &WsHarness,
    path: &str,
    extensions: Option<&str>,
) -> WsClient {
    let mut stream = TcpStream::connect(("127.0.0.1", harness.proxy_port))
        .await
        .unwrap();
    let authority = format!("127.0.0.1:{}", harness.origin_port);
    let connect = format!("CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n\r\n");
    stream.write_all(connect.as_bytes()).await.unwrap();
    let mut buffer = [0_u8; 1024];
    let mut read = 0;
    loop {
        let count = stream.read(&mut buffer[read..]).await.unwrap();
        assert!(count > 0, "proxy closed before CONNECT response");
        read += count;
        if buffer[..read]
            .windows(4)
            .any(|window| window == b"\r\n\r\n")
        {
            break;
        }
        assert!(read < buffer.len(), "CONNECT response too large");
    }
    let head = String::from_utf8_lossy(&buffer[..read]).to_string();
    assert!(head.starts_with("HTTP/1.1 200"), "CONNECT failed: {head}");

    let mut request = http::Request::builder()
        .uri(format!("ws://{authority}{path}"))
        .header("host", &authority)
        .header("connection", "Upgrade")
        .header("upgrade", "websocket")
        .header("sec-websocket-version", "13")
        .header("sec-websocket-key", "dGhlIHNhbXBsZSBub25jZQ==")
        .body(())
        .unwrap();
    if let Some(extensions) = extensions {
        request.headers_mut().append(
            "sec-websocket-extensions",
            http::HeaderValue::from_str(extensions).unwrap(),
        );
    }
    let (client, response) = client_async(request, stream).await.unwrap();
    assert_eq!(response.status(), 101);
    client
}

pub async fn next(client: &mut WsClient, timeout: Duration) -> Option<Message> {
    tokio::time::timeout(timeout, client.next())
        .await
        .ok()
        .flatten()
        .and_then(Result::ok)
}

pub async fn send_text(client: &mut WsClient, text: &str) {
    client
        .send(Message::Text(text.to_string().into()))
        .await
        .unwrap();
}

pub async fn send_binary(client: &mut WsClient, data: Vec<u8>) {
    client.send(Message::Binary(data.into())).await.unwrap();
}

pub async fn send_ping(client: &mut WsClient, payload: &[u8]) {
    client
        .send(Message::Ping(payload.to_vec().into()))
        .await
        .unwrap();
}

pub async fn send_close(client: &mut WsClient, code: u16, reason: &str) {
    let frame = hudsucker::tokio_tungstenite::tungstenite::protocol::CloseFrame {
        code: code.into(),
        reason: reason.to_string().into(),
    };
    client.send(Message::Close(Some(frame))).await.unwrap();
}

pub async fn wait_until<F: Fn() -> bool>(predicate: F, timeout: Duration) -> bool {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if predicate() {
            return true;
        }
        if tokio::time::Instant::now() >= deadline {
            return false;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_queue(intercept: &InterceptState, timeout: Duration) -> InterceptView {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if let Some(view) = intercept
            .queue()
            .into_iter()
            .find(|view| view.kind == "websocket")
        {
            return view;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "websocket frame never entered the intercept queue"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_session(db: &Db, timeout: Duration) -> WsSessionDto {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if let Some(session) = db
            .list_websocket_sessions(10, 0)
            .await
            .unwrap()
            .into_iter()
            .next()
        {
            return session;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "websocket session was not persisted"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_session_status(db: &Db, status: &str, timeout: Duration) -> WsSessionDto {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if let Some(session) = db
            .list_websocket_sessions(10, 0)
            .await
            .unwrap()
            .into_iter()
            .find(|session| session.status == status)
        {
            return session;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "websocket session did not reach status {status}"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_session_counts(db: &Db, timeout: Duration) -> WsSessionDto {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if let Some(session) = db
            .list_websocket_sessions(10, 0)
            .await
            .unwrap()
            .into_iter()
            .find(|session| session.frame_count_c2s > 0 && session.frame_count_s2c > 0)
        {
            return session;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "websocket session frame counters did not update"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_sessions(db: &Db, minimum: usize, timeout: Duration) -> Vec<WsSessionDto> {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        let sessions = db.list_websocket_sessions(10, 0).await.unwrap();
        if sessions.len() >= minimum {
            return sessions;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "expected at least {minimum} websocket sessions, got {}",
            sessions.len()
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn wait_for_frames(
    db: &Db,
    session_id: i64,
    minimum: usize,
    timeout: Duration,
) -> Vec<WsFrameDto> {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        let frames = db
            .list_websocket_frames(session_id, None, None, 100, 0)
            .await
            .unwrap();
        if frames.len() >= minimum {
            return frames;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "expected at least {minimum} websocket frames, got {}",
            frames.len()
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

pub async fn frame_detail(db: &Db, frame_id: i64) -> WsFrameDetailDto {
    db.get_websocket_frame(frame_id).await.unwrap().unwrap()
}

pub fn seen_text(harness: &WsHarness, needle: &str) -> bool {
    harness
        .seen_frames
        .lock()
        .unwrap()
        .iter()
        .any(|entry| entry.contains(needle))
}

pub fn seen_headers(harness: &WsHarness) -> Vec<http::HeaderMap> {
    harness.seen_headers.lock().unwrap().clone()
}

pub fn event_count(harness: &WsHarness, name: &str) -> usize {
    harness
        .events
        .lock()
        .unwrap()
        .iter()
        .filter(|event| *event == name)
        .count()
}
