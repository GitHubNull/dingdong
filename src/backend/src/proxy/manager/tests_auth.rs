//! 平台认证（401 Basic/Digest）经真实代理栈的端到端测试。

use std::net::IpAddr;
use std::sync::Arc;

use base64::Engine;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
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

fn test_manager_with_platform_auth(
    temp: &TempDir,
    rule: crate::network::settings::PlatformAuthRule,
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
    let mut connections = store.snapshot().connections;
    connections.platform_auth.rules.push(rule);
    store.update_connections(connections).unwrap();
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

async fn spawn_auth_origin(
    challenge: &'static str,
    expected_prefix: String,
) -> (u16, Arc<std::sync::atomic::AtomicUsize>) {
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = origin.local_addr().unwrap().port();
    let counter = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let shared = Arc::clone(&counter);
    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = origin.accept().await else {
                return;
            };
            let mut buffer = [0u8; 8192];
            let read = socket.read(&mut buffer).await.unwrap_or(0);
            shared.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            let text = String::from_utf8_lossy(&buffer[..read]).to_string();
            let has_auth = text.lines().any(|line| {
                line.to_ascii_lowercase().starts_with("authorization:")
                    && line.contains(&expected_prefix)
            });
            let response = if has_auth {
                "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 4\r\nConnection: close\r\n\r\nauth".to_string()
            } else {
                format!(
                    "HTTP/1.1 401 Unauthorized\r\n{challenge}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                )
            };
            let _ = socket.write_all(response.as_bytes()).await;
            let _ = socket.shutdown().await;
        }
    });
    (port, counter)
}

#[tokio::test]
async fn basic_platform_auth_retries_and_returns_final_200() {
    let temp = tempfile::tempdir().unwrap();
    let mut rule = crate::network::settings::PlatformAuthRule {
        destination_host: "127.0.0.1".into(),
        auth_type: crate::network::settings::AuthType::Basic,
        username: "user".into(),
        password: "pass".into(),
        ..Default::default()
    };
    rule.enabled = true;
    let manager = test_manager_with_platform_auth(&temp, rule);
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let (origin_port, origin_task) = spawn_auth_origin(
        "WWW-Authenticate: Basic realm=\"test\"",
        format!(
            "Basic {}",
            base64::engine::general_purpose::STANDARD.encode("user:pass")
        ),
    )
    .await;
    let proxy = reqwest::Proxy::all(format!("http://127.0.0.1:{}", status.port)).unwrap();
    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(proxy)
        .build()
        .unwrap();
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/x"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status().as_u16(), 200);
    assert_eq!(response.text().await.unwrap(), "auth");
    manager.stop().await.unwrap();
    drop(client);
    assert!(origin_task.load(std::sync::atomic::Ordering::SeqCst) >= 2);
}

#[tokio::test]
async fn digest_platform_auth_retries_and_returns_final_200() {
    let temp = tempfile::tempdir().unwrap();
    let mut rule = crate::network::settings::PlatformAuthRule {
        destination_host: "127.0.0.1".into(),
        auth_type: crate::network::settings::AuthType::Digest,
        username: "Mufasa".into(),
        password: "Circle Of Life".into(),
        ..Default::default()
    };
    rule.enabled = true;
    let manager = test_manager_with_platform_auth(&temp, rule);
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let (origin_port, origin_task) = spawn_auth_origin(
        "WWW-Authenticate: Digest realm=\"testrealm@host.com\", nonce=\"dcd98b7102dd2f0e8b11d0f600bfb0c093\", qop=\"auth\"",
        "Digest username=\"Mufasa\"".to_string(),
    )
    .await;
    let proxy = reqwest::Proxy::all(format!("http://127.0.0.1:{}", status.port)).unwrap();
    let client = reqwest::Client::builder()
        .no_proxy()
        .proxy(proxy)
        .build()
        .unwrap();
    let response = client
        .get(format!("http://127.0.0.1:{origin_port}/dir/index.html"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status().as_u16(), 200);
    manager.stop().await.unwrap();
    drop(client);
    assert!(origin_task.load(std::sync::atomic::Ordering::SeqCst) >= 2);
}
