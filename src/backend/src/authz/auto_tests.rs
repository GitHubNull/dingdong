//! 自动化测试集成测试：真实 TCP 上游 + 真实 replay 内核 + 临时 DB。
//! 覆盖门控链（开关/Scope/去重/Mock 跳过）与正向执行（建目标 → auto 运行 → 结果入库）。

use std::collections::HashMap;
use std::sync::Arc;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::auto::on_proxied_response;
use super::config::AuthzConfig;
use super::scope::AuthzScopeEntry;
use super::AuthzService;
use crate::db::{Db, RequestInsert};

fn test_service(root: &std::path::Path, db: Db) -> Arc<AuthzService> {
    let sink: crate::events::EventSink = Arc::new(|_: &'static str, _: serde_json::Value| {});
    let plugins =
        Arc::new(crate::plugin::PluginRuntime::new(&root.join("config"), sink.clone()).unwrap());
    let network_store =
        crate::network::NetworkConfigStore::load(root.join("config").join("network.yaml"));
    let network = Arc::new(crate::network::NetworkState::new(network_store, sink.clone()).unwrap());
    let scope = Arc::new(crate::scope::ScopeStore::load(
        root.join("config").join("scope.yaml"),
    ));
    // 种子一个启用会话（Authorization 头）
    let session_yaml = r#"version: 1
autoReplace: true
modules:
  repeater: true
  intruder: true
  proxy: false
  authz: false
scope:
  mode: none
  customPrefixes: []
sessions:
  - id: s1
    name: 管理员
    description: ''
    group: ''
    enabled: true
    active: false
    fields:
      - name: Authorization
        value: Bearer admin
        location: header
        path: ''
fieldDefs: []
plans: []
defaultFields: []
"#;
    std::fs::write(root.join("config").join("session.yaml"), session_yaml).unwrap();
    let session = Arc::new(crate::session::SessionService::load_layered(
        root.join("config").join("session.yaml"),
        None,
    ));
    let replay = Arc::new(crate::replay::ReplayService::new(
        db.clone(),
        plugins,
        Arc::new(crate::traffic::TrafficService::load(
            root.join("traffic.yaml"),
        )),
        network,
        Arc::clone(&scope),
        Arc::clone(&session),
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
        sink.clone(),
    ));
    Arc::new(AuthzService::new(
        db,
        replay,
        session,
        scope,
        sink,
        root.join("config"),
    ))
}

/// 启动应答固定 200 JSON 的上游，accept 循环直到 listener 丢弃。
async fn spawn_upstream() -> String {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = listener.accept().await else {
                break;
            };
            tokio::spawn(async move {
                let mut buffer = [0u8; 4096];
                let _ = socket.read(&mut buffer).await;
                let _ = socket
                    .write_all(
                        b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}",
                    )
                    .await;
            });
        }
    });
    format!("http://{address}/api/users/1")
}

fn insert_request_sync(url: &str) -> RequestInsert {
    RequestInsert {
        project_id: 1,
        method: "GET".to_string(),
        url: url.to_string(),
        host: "127.0.0.1".to_string(),
        path: "/api/users/1".to_string(),
        query: None,
        headers: HashMap::from([("Authorization".to_string(), "Bearer admin".to_string())]),
        body: Vec::new(),
        content_type: None,
        timestamp: "2026-12-06T00:00:00.000Z".to_string(),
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
    }
}

/// 等待目标出现（自动测试为异步执行），超时 5s。
async fn wait_targets(service: &Arc<AuthzService>, expect: usize) -> usize {
    for _ in 0..50 {
        let count = service.list_targets().await.unwrap().len();
        if count >= expect {
            return count;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    service.list_targets().await.unwrap().len()
}

async fn wait_runs_done(service: &Arc<AuthzService>) -> Vec<crate::authz::AuthzRunDto> {
    for _ in 0..50 {
        let runs = service.list_runs(10).await.unwrap();
        if runs.iter().all(|run| run.status != "running") && !runs.is_empty() {
            return runs;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    service.list_runs(10).await.unwrap()
}

#[tokio::test]
async fn auto_test_gates_and_executes() {
    let temp = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(temp.path().join("config")).unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let service = test_service(temp.path(), db.clone());
    let url = spawn_upstream().await;

    // 关闭状态：不打点
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        None,
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(wait_targets(&service, 1).await, 0, "开关关闭不得建目标");

    // 开启但 Scope 未命中
    let mut config = service.get_config().await.unwrap();
    config.auto_test_enabled = true;
    service.save_config(config).await.unwrap();
    service
        .save_scope_entry(AuthzScopeEntry {
            id: 0,
            name: "其它".to_string(),
            url_pattern: "*elsewhere.example/*".to_string(),
            enabled: true,
            description: String::new(),
            created_at: String::new(),
        })
        .await
        .unwrap();
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        None,
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(wait_targets(&service, 1).await, 0, "Scope 外不得建目标");

    // 修正 Scope 命中：正向执行（建目标 + auto 运行 + 结果入库）
    service
        .save_scope_entry(AuthzScopeEntry {
            id: 0,
            name: "目标".to_string(),
            url_pattern: "*127.0.0.1*/api/*".to_string(),
            enabled: true,
            description: String::new(),
            created_at: String::new(),
        })
        .await
        .unwrap();
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        None,
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(wait_targets(&service, 1).await, 1, "命中 Scope 应建目标");

    let runs = wait_runs_done(&service).await;
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].mode, "auto");
    assert_eq!(runs[0].status, "finished");
    let results = service.list_results(runs[0].id).await.unwrap();
    assert_eq!(results.len(), 1, "一个启用会话 → 一条结果");
    assert_eq!(results[0].session_name, "管理员");
    assert_eq!(results[0].status_code, 200);

    // 运行时去重：同 URL 再次命中不再建目标
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        None,
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(wait_targets(&service, 2).await, 1, "去重键已处理应跳过");
    assert_eq!(service.auto_state().1, 1);

    // 清除去重记录后同 URL 再次执行
    service.clear_dedup_keys();
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        None,
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(wait_targets(&service, 2).await, 2, "清除去重后应再次建目标");
}

#[tokio::test]
async fn auto_test_skips_mock_note() {
    let temp = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(temp.path().join("config")).unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let service = test_service(temp.path(), db.clone());
    let url = spawn_upstream().await;
    let config = AuthzConfig {
        auto_test_enabled: true,
        ..service.get_config().await.unwrap()
    };
    service.save_config(config).await.unwrap();
    service
        .save_scope_entry(AuthzScopeEntry {
            id: 0,
            name: "全部".to_string(),
            url_pattern: "*".to_string(),
            enabled: true,
            description: String::new(),
            created_at: String::new(),
        })
        .await
        .unwrap();
    let request_id = db
        .insert_request(insert_request_sync(&url))
        .await
        .unwrap()
        .0;
    on_proxied_response(
        &service,
        request_id,
        &url,
        Some("[Mock] 规则A"),
        200,
        &HashMap::new(),
        b"{}",
    );
    assert_eq!(
        wait_targets(&service, 1).await,
        0,
        "Mock 命中请求不参与自动测试"
    );
}
