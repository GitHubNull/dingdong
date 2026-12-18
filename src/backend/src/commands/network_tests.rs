//! 网络设置保存编排测试：试启重启与落盘失败回滚。

use std::sync::Arc;

use crate::cert::CertManager;
use crate::db::Db;
use crate::events::EventSink;
use crate::intercept::InterceptState;
use crate::network::{NetworkConfigStore, NetworkState};
use crate::proxy::config::{ListenerConfig, ProxyConfigStore};
use crate::proxy::ProxyManager;
use crate::replay::ReplayService;
use crate::traffic::TrafficService;

struct Harness {
    _temp: tempfile::TempDir,
    network: Arc<NetworkState>,
    proxy: ProxyManager,
    replay: Arc<ReplayService>,
    _db: Db,
}

fn noop_sink() -> EventSink {
    Arc::new(|_: &'static str, _: serde_json::Value| {})
}

fn harness() -> Harness {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let cert = Arc::new(CertManager::load_or_create(&temp.path().join("certs")).unwrap());
    let plugins = Arc::new(
        crate::plugin::PluginRuntime::new(&temp.path().join("config"), noop_sink()).unwrap(),
    );
    let traffic = Arc::new(TrafficService::load(
        temp.path().join("config").join("traffic.yaml"),
    ));
    let network = Arc::new(
        NetworkState::new(
            NetworkConfigStore::load(temp.path().join("config").join("network.yaml")),
            noop_sink(),
        )
        .unwrap(),
    );
    let proxy = ProxyManager::new(crate::proxy::ProxyManagerDeps {
        db: db.clone(),
        cert,
        emit: noop_sink(),
        intercept: Arc::new(InterceptState::without_events()),
        plugins: Arc::clone(&plugins),
        traffic: Arc::clone(&traffic),
        network: Arc::clone(&network),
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
        config: Arc::new(ProxyConfigStore::load(
            temp.path().join("config").join("proxy.yaml"),
        )),
    });
    let replay = Arc::new(ReplayService::new(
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
            temp.path().join("pipeline-script-cache"),
            None,
        )),
        noop_sink(),
    ));
    Harness {
        _temp: temp,
        network,
        proxy,
        replay,
        _db: db,
    }
}

fn listener() -> ListenerConfig {
    ListenerConfig {
        host: "127.0.0.1".parse().unwrap(),
        port: 0,
    }
}

#[tokio::test]
async fn saving_connector_section_restarts_running_proxy() {
    let h = harness();
    h.proxy.start_for_test(vec![listener()]).await.unwrap();
    assert!(h.proxy.is_running().await);

    let previous = h.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.connections.timeouts.connect = 30;
    let emit_calls = Arc::new(std::sync::Mutex::new(0usize));
    let recorded = Arc::clone(&emit_calls);
    let result = super::apply_network_save(
        &h.network,
        &h.proxy,
        &h.replay,
        "connections",
        previous,
        candidate.clone(),
        {
            let store = h.network.store();
            let section = candidate.connections.clone();
            move || store.update_connections(section)
        },
        move |_, _| {
            *recorded.lock().unwrap() += 1;
        },
    )
    .await
    .unwrap();
    assert!(result.restarted);
    assert_eq!(result.config.connections.timeouts.connect, 30);
    assert!(h.proxy.is_running().await);
    assert_eq!(*emit_calls.lock().unwrap(), 1);
    h.proxy.stop().await.unwrap();
}

#[tokio::test]
async fn persist_failure_rolls_back_proxy_and_runtime() {
    let h = harness();
    h.proxy.start_for_test(vec![listener()]).await.unwrap();

    let previous = h.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.connections.timeouts.connect = 45;
    let result = super::apply_network_save(
        &h.network,
        &h.proxy,
        &h.replay,
        "connections",
        previous.clone(),
        candidate,
        || Err("磁盘已满（模拟）".to_string()),
        |_, _| {},
    )
    .await;
    let error = result.expect_err("保存应失败");
    assert!(error.contains("已恢复原监听"), "error={error}");
    assert!(h.proxy.is_running().await);
    assert_eq!(
        h.network.snapshot().settings.connections.timeouts.connect,
        previous.connections.timeouts.connect
    );
    h.proxy.stop().await.unwrap();
}

#[tokio::test]
async fn http_streaming_save_does_not_restart_proxy() {
    let h = harness();
    h.proxy.start_for_test(vec![listener()]).await.unwrap();
    let previous = h.network.snapshot().settings.clone();
    let mut candidate = previous.clone();
    candidate.http.streaming.store_responses = false;
    let result = super::apply_network_save(
        &h.network,
        &h.proxy,
        &h.replay,
        "http",
        previous,
        candidate.clone(),
        {
            let store = h.network.store();
            let http = candidate.http.clone();
            move || store.update_http(http)
        },
        |_, _| {},
    )
    .await
    .unwrap();
    assert!(!result.restarted);
    assert!(!h.network.snapshot().settings.http.streaming.store_responses);
    h.proxy.stop().await.unwrap();
}
