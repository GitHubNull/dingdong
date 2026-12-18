use std::sync::Arc;
use std::time::Duration;

use hudsucker::Proxy;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
use crate::plugin::PluginRuntime;
use crate::proxy::authority::CaAuthority;
use crate::proxy::handler::{CaptureHandler, CaptureState};
use crate::traffic::TrafficService;

#[tokio::test]
async fn plugin_pre_send_modifies_proxied_request() {
    let temp = tempfile::tempdir().unwrap();
    let sink: EventSink = Arc::new(|_, _| {});
    let plugins = Arc::new(PluginRuntime::new(&temp.path().join("config"), sink).unwrap());
    let plugin_dir = temp.path().join("hdr");
    std::fs::create_dir_all(&plugin_dir).unwrap();
    std::fs::write(
        plugin_dir.join("plugin.yaml"),
        "name: hdr\nversion: \"1.0.0\"\nhooks: [preSend]\npriority: 100\n",
    )
    .unwrap();
    std::fs::write(
        plugin_dir.join("main.go"),
        r#"
func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod {
    headers := map[string]string{}
    for k, v := range req.Headers {
        headers[k] = v
    }
    headers["x-plugin-seen"] = "yes"
    return &RequestMod{Headers: headers}
}
"#,
    )
    .unwrap();
    let plugin = plugins.add_plugin(&plugin_dir).unwrap();
    plugins.set_enabled(&plugin.id, true).await.unwrap();
    for info in plugins.list_info() {
        assert!(
            info.last_error.is_none(),
            "{}: {:?}",
            info.name,
            info.last_error
        );
    }

    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let authority = CaAuthority::new(cert.ca_pem(), cert.key_pem()).unwrap();

    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let read = socket.read(&mut buffer).await.unwrap();
        let request = String::from_utf8_lossy(&buffer[..read]).to_string();
        let marker = if request.to_ascii_lowercase().contains("x-plugin-seen: yes") {
            "with-plugin"
        } else {
            "plain"
        };
        let body = format!("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", marker.len(), marker);
        socket.write_all(body.as_bytes()).await.unwrap();
    });

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let emit: EventSink = Arc::new(|_, _| {});
    let state = Arc::new(CaptureState {
        db: db.clone(),
        network_bridge: crate::proxy::handler::NetworkBridge::for_test(),
        emit,
        cert: Arc::clone(&cert),
        intercept: Arc::new(InterceptState::without_events()),
        plugins,
        traffic: Arc::new(TrafficService::load(
            temp.path().join("config").join("traffic.yaml"),
        )),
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
        .timeout(Duration::from_secs(15))
        .build()
        .unwrap();
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/plugin"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.text().await.unwrap(), "with-plugin");
    origin_task.await.unwrap();

    let mut captured = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            captured = Some(row.clone());
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let row = captured.expect("captured request");
    assert!(
        row.is_modified,
        "plugin-modified request should be marked modified"
    );

    let _ = shutdown_tx.send(());
    let _ = tokio::time::timeout(Duration::from_secs(3), proxy_task).await;
}
