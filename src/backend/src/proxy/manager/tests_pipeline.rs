//! 流水线挂点集成测试：AES 应用层加密场景——线上字节直通、历史展示明文、
//! 密钥从响应头提取（核心场景）。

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
use crate::pipeline::{PipelineService, PipelineStore};
use crate::plugin::PluginRuntime;
use crate::proxy::authority::CaAuthority;
use crate::proxy::handler::{CaptureHandler, CaptureState};
use crate::traffic::TrafficService;

const KEY_HEX: &str = "30313233343536373839616263646566"; // "0123456789abcdef"
const IV_HEX: &str = "30313233343536373839616263646566";

fn test_plugins(temp: &TempDir) -> Arc<PluginRuntime> {
    let sink: EventSink = Arc::new(|_, _| {});
    Arc::new(PluginRuntime::new(&temp.path().join("config"), sink).unwrap())
}

/// 响应头带密钥（hex），body = base64(AES-128-CBC(明文)) 的「显示前」图。
fn pipeline_config_yaml() -> String {
    format!(
        r#"version: 1
enabled: true
graphs:
  - id: g-resp
    name: 响应解密
    hook: preDisplay
    direction: response
    enabled: true
    nodes:
      - id: n1
        kind: extract
        name: 提取密钥
        enabled: true
        params:
          source: header
          selector: X-Enc-Key
          saveAs: key
      - id: n2
        kind: decrypt
        name: AES 解密
        enabled: true
        params:
          algorithm: aes-128-cbc
          key: "{{{{key}}}}"
          keyEncoding: hex
          iv: "{IV_HEX}"
          ivEncoding: hex
          inputEncoding: base64
          target:
            location: body
    edges:
      - from: n1
        to: n2
  - id: g-req
    name: 请求解密
    hook: preDisplay
    direction: request
    enabled: true
    nodes:
      - id: n1
        kind: decrypt
        name: AES 解密
        enabled: true
        params:
          algorithm: aes-128-cbc
          key: "{KEY_HEX}"
          keyEncoding: hex
          iv: "{IV_HEX}"
          ivEncoding: hex
          inputEncoding: base64
          target:
            location: body
    edges: []
"#
    )
}

pub(super) fn capture_state(
    temp: &TempDir,
    db: &Db,
    pipeline: Arc<PipelineService>,
) -> Arc<CaptureState> {
    Arc::new(CaptureState {
        db: db.clone(),
        network_bridge: crate::proxy::handler::NetworkBridge::for_test(),
        emit: Arc::new(|_, _| {}),
        cert: Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap()),
        intercept: Arc::new(InterceptState::without_events()),
        plugins: test_plugins(temp),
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
        pipeline,
        proxy_port: 0, // 占位：真实端口由调用方 listener 决定
        ws_sessions: crate::proxy::ws_handler::WsSessionRegistry::new(),
        ws_intercept_wait: crate::proxy::ws_handler::DEFAULT_WS_INTERCEPT_WAIT,
    })
}

pub(super) fn build_proxy(
    temp: &TempDir,
    db: &Db,
    listener: TcpListener,
    pipeline: Arc<PipelineService>,
) -> (
    tokio::sync::oneshot::Sender<()>,
    tokio::task::JoinHandle<()>,
    Arc<CaptureState>,
) {
    let state = capture_state(temp, db, pipeline);
    let authority = CaAuthority::new(state.cert.ca_pem(), state.cert.key_pem()).unwrap();
    let (shutdown_tx, shutdown_rx) = tokio::sync::oneshot::channel();
    let provider = hudsucker::rustls::crypto::ring::default_provider();
    let proxy = Proxy::builder()
        .with_listener(listener)
        .with_ca(authority)
        .with_rustls_connector(provider)
        .with_http_handler(CaptureHandler::new(state.clone()))
        .with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        })
        .build()
        .unwrap();
    let task = tokio::spawn(async move {
        let _ = proxy.start().await;
    });
    (shutdown_tx, task, state)
}

fn pipeline_service(temp: &TempDir) -> Arc<PipelineService> {
    let user = temp.path().join("config").join("pipeline.yaml");
    std::fs::create_dir_all(user.parent().unwrap()).unwrap();
    std::fs::write(&user, pipeline_config_yaml()).unwrap();
    Arc::new(PipelineService::new(
        Some(PipelineStore::new(&user, None)),
        temp.path().join("pipeline-script-cache"),
        None,
    ))
}

/// AES 加密辅助（与节点同参数）。
fn encrypt_body(plaintext: &[u8]) -> String {
    use crate::pipeline::crypto_sym::{sym_encrypt, SymAlgorithm};
    let key = hex::decode(KEY_HEX).unwrap();
    let iv = hex::decode(IV_HEX).unwrap();
    let cipher = sym_encrypt(SymAlgorithm::Aes128Cbc, &key, &iv, plaintext).unwrap();
    STANDARD.encode(&cipher)
}

mod hex {
    pub fn decode(text: &str) -> Result<Vec<u8>, String> {
        (0..text.len())
            .step_by(2)
            .map(|index| u8::from_str_radix(&text[index..index + 2], 16).map_err(|e| e.to_string()))
            .collect()
    }
}

#[tokio::test]
async fn pipeline_decrypts_history_but_wire_bytes_pass_through() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let pipeline = pipeline_service(&temp);

    // 上游：响应头带密钥 + base64(AES(明文)) 响应体；记录收到的请求体原文。
    let received_request = Arc::new(Mutex::new(Vec::<u8>::new()));
    let received_clone = Arc::clone(&received_request);
    let plain_response = "响应明文内容-secret";
    let cipher_response = encrypt_body(plain_response.as_bytes());
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = vec![0u8; 65536];
        let n = socket.read(&mut buffer).await.unwrap();
        // 粗提取请求体（空行之后）。
        let request = buffer[..n].to_vec();
        if let Some(pos) = request.windows(4).position(|w| w == b"\r\n\r\n") {
            *received_clone.lock().unwrap() = request[pos + 4..].to_vec();
        }
        let body = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nX-Enc-Key: {KEY_HEX}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            cipher_response.len(),
            cipher_response
        );
        socket.write_all(body.as_bytes()).await.unwrap();
        cipher_response
    });

    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let (_shutdown, proxy_task, _state) = build_proxy(&temp, &db, listener, pipeline);

    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(reqwest::Proxy::http(format!("http://127.0.0.1:{proxy_port}")).unwrap())
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();

    // 请求方向：客户端发密文 body。
    let plain_request = "请求明文-payload";
    let cipher_request = encrypt_body(plain_request.as_bytes());
    let response = client
        .post(format!("http://127.0.0.1:{origin_port}/enc"))
        .header("content-type", "text/plain")
        .body(cipher_request.clone())
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    // 线上字节直通：客户端拿到的响应仍是密文（接收端只认密文）。
    let response_text = response.text().await.unwrap();
    let cipher_response = origin_task.await.unwrap();
    assert_eq!(response_text, cipher_response);
    // 上游收到的请求体逐字节等于客户端发出的密文（未修改直通）。
    assert_eq!(
        received_request.lock().unwrap().as_slice(),
        cipher_request.as_bytes()
    );

    // 历史（展示副本）为明文：请求与响应都是。
    let mut detail = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(candidate) = db.get_request(row.id).await.unwrap() {
                if candidate.response.is_some() {
                    detail = Some(candidate);
                    break;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let detail = detail.expect("captured request with response");
    assert_eq!(
        STANDARD.decode(&detail.request.body).unwrap(),
        plain_request.as_bytes()
    );
    let response_row = detail.response.unwrap();
    assert_eq!(
        STANDARD.decode(&response_row.body).unwrap(),
        plain_response.as_bytes()
    );

    drop(_shutdown);
    drop(proxy_task);
}

#[tokio::test]
async fn pipeline_disabled_leaves_everything_untouched() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    // 不建 pipeline.yaml：服务为默认关闭。
    let pipeline = Arc::new(PipelineService::new(
        Some(PipelineStore::new(
            temp.path().join("config").join("pipeline.yaml"),
            None,
        )),
        temp.path().join("pipeline-script-cache"),
        None,
    ));

    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let origin_task = tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 3\r\nConnection: close\r\n\r\nraw")
            .await
            .unwrap();
    });
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let proxy_port = listener.local_addr().unwrap().port();
    let (_shutdown, proxy_task, _state) = build_proxy(&temp, &db, listener, pipeline);

    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(reqwest::Proxy::http(format!("http://127.0.0.1:{proxy_port}")).unwrap())
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap();
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/plain"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.text().await.unwrap(), "raw");
    origin_task.await.unwrap();

    let mut detail = None;
    for _ in 0..100 {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.first() {
            if let Some(candidate) = db.get_request(row.id).await.unwrap() {
                if candidate.response.is_some() {
                    detail = Some(candidate);
                    break;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let detail = detail.expect("captured");
    assert_eq!(
        STANDARD.decode(&detail.response.unwrap().body).unwrap(),
        b"raw"
    );
    drop(_shutdown);
    drop(proxy_task);
}
