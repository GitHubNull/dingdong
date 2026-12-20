use std::sync::Arc;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};
use tokio::net::TcpListener;

use super::tests_manual_binding::{encode_graph, pipeline_service, replay_rows, test_service};
use super::*;
use crate::db::Db;
use crate::pipeline::model::{Direction, Graph, HookPoint, NodeKind};
use crate::session::SessionChannel;

fn decode_graph(id: &str, name: &str, hook: HookPoint, direction: Direction) -> Graph {
    let mut graph = encode_graph(id, name, hook, direction, true);
    graph.nodes[0].kind = NodeKind::Decode;
    graph
}

fn empty_graph(id: &str, name: &str, hook: HookPoint, direction: Direction) -> Graph {
    Graph {
        id: id.to_string(),
        name: name.to_string(),
        hook,
        direction,
        enabled: true,
        nodes: vec![],
        edges: vec![],
    }
}

#[tokio::test]
async fn bound_replay_blocks_all_pre_encryption_failures_without_network_or_plaintext() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = listener.local_addr().unwrap();
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let pipeline = pipeline_service(
        temp.path(),
        vec![
            encode_graph("g-enc", "加密", HookPoint::Manual, Direction::Request, true),
            {
                let mut disabled =
                    encode_graph("g-off", "停用", HookPoint::Manual, Direction::Request, true);
                disabled.enabled = false;
                disabled
            },
            encode_graph(
                "g-resp",
                "响应向",
                HookPoint::Manual,
                Direction::Response,
                true,
            ),
            encode_graph(
                "g-live",
                "自动图",
                HookPoint::PreSend,
                Direction::Request,
                true,
            ),
            decode_graph("g-fail", "失败图", HookPoint::Manual, Direction::Request),
            empty_graph("g-noop", "空图", HookPoint::Manual, Direction::Request),
        ],
        false,
    );
    let service = test_service(temp.path(), db.clone(), pipeline);
    let base = |binding: Value, body_decoded: bool| {
        json!({
            "method": "POST",
            "url": format!("http://{address}/api"),
            "headers": {"Content-Type": "text/plain", "X-Secret": "plain-secret-header"},
            "body": "plain-secret-body",
            "bodyDecoded": body_decoded,
            "original_request_id": 1,
            "manualPipeline": binding
        })
    };
    let cases: Vec<(&str, Value, bool, &str)> = vec![
        ("ghost", json!({"encryptGraphId": "ghost"}), false, "不存在"),
        ("g-off", json!({"encryptGraphId": "g-off"}), false, "已停用"),
        (
            "g-resp",
            json!({"encryptGraphId": "g-resp"}),
            false,
            "方向不匹配",
        ),
        (
            "g-live",
            json!({"encryptGraphId": "g-live"}),
            false,
            "不是手动执行图",
        ),
        (
            "g-fail",
            json!({"encryptGraphId": "g-fail"}),
            false,
            "失败图",
        ),
        (
            "g-noop",
            json!({"encryptGraphId": "g-noop"}),
            false,
            "未修改报文",
        ),
        ("non-object", json!("oops"), false, "绑定无效"),
        ("empty-object", json!({}), false, "绑定无效"),
        (
            "blank-id",
            json!({"encryptGraphId": "   "}),
            false,
            "绑定无效",
        ),
        (
            "non-string-id",
            json!({"encryptGraphId": 7}),
            false,
            "绑定无效",
        ),
        (
            "body-decoded",
            json!({"encryptGraphId": "g-enc"}),
            true,
            "bodyDecoded",
        ),
    ];
    for (label, binding, body_decoded, expected) in cases {
        let error = service
            .replay(base(binding, body_decoded))
            .await
            .unwrap_err();
        assert!(
            error.starts_with(MANUAL_PIPELINE_BLOCKED_PREFIX),
            "{label}: {error}"
        );
        assert!(error.contains(expected), "{label}: {error}");
        assert!(!error.contains("plain-secret"), "{label}: {error}");
        assert!(!error.contains("encode 插件"), "{label}: {error}");
    }
    // 非 Repeater 通道直接拒绝（敏感失败）。
    let data = base(json!({"encryptGraphId": "ghost"}), false);
    let failure = service
        .execute_with_channel(&service.client(), &data, None, SessionChannel::Authz)
        .await
        .err()
        .expect("非 Repeater 通道应拒绝");
    assert!(failure.sensitive);
    assert!(
        failure.message.contains("仅支持重放通道"),
        "{}",
        failure.message
    );

    // 全程不发网、不落明文：无连接、无流量日志、无重放历史。
    assert!(
        tokio::time::timeout(Duration::from_millis(80), listener.accept())
            .await
            .is_err()
    );
    assert_eq!(replay_rows(&db).await, 0);
    assert!(service.history(10, 0).await.unwrap().is_empty());
}

#[tokio::test]
async fn bound_replay_streaming_route_rejected_without_record() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let address = listener.local_addr().unwrap();
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let emit: crate::events::EventSink = Arc::new(|_: &'static str, _: Value| {});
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
        prefix: format!("http://{address}/stream"),
        include_subdomains: false,
        ..Default::default()
    }];
    network.store().update_http(http_section).unwrap();
    network.refresh_runtime().unwrap();
    let pipeline = pipeline_service(
        temp.path(),
        vec![encode_graph(
            "g-enc",
            "加密",
            HookPoint::Manual,
            Direction::Request,
            true,
        )],
        false,
    );
    let service = ReplayService::new(
        db.clone(),
        Arc::new(
            crate::plugin::PluginRuntime::new(&temp.path().join("config"), emit.clone()).unwrap(),
        ),
        Arc::new(crate::traffic::TrafficService::load(
            temp.path().join("traffic.yaml"),
        )),
        network,
        Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("config").join("scope.yaml"),
        )),
        Arc::new(crate::session::SessionService::new(None)),
        Arc::new(crate::environment::EnvironmentService::new(
            None,
            temp.path().join("environment-script-cache"),
            None,
        )),
        pipeline,
        emit,
    );
    let error = service
        .replay(json!({
            "method": "POST",
            "url": format!("http://{address}/stream"),
            "headers": {"Content-Type": "text/plain", "X-Secret": "plain-secret-header"},
            "body": "plain-secret-body",
            "original_request_id": 1,
            "manualPipeline": {"encryptGraphId": "g-enc"}
        }))
        .await
        .unwrap_err();
    assert!(error.starts_with(MANUAL_PIPELINE_BLOCKED_PREFIX), "{error}");
    assert!(error.contains("流式"), "{error}");
    assert!(!error.contains("plain-secret"), "{error}");
    assert!(
        tokio::time::timeout(Duration::from_millis(80), listener.accept())
            .await
            .is_err()
    );
    assert_eq!(replay_rows(&db).await, 0);
    assert!(service.history(10, 0).await.unwrap().is_empty());
}

#[tokio::test]
async fn bound_replay_network_failure_after_encryption_records_ciphertext() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("dingdong.db")).unwrap();
    let pipeline = pipeline_service(
        temp.path(),
        vec![encode_graph(
            "g-enc",
            "加密",
            HookPoint::Manual,
            Direction::Request,
            true,
        )],
        false,
    );
    let service = test_service(temp.path(), db.clone(), pipeline);
    // 预留后立即释放端口：连接会被拒绝（绑定加密成功后的网络失败）。
    let address = {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        listener.local_addr().unwrap()
    };
    let error = service
        .replay(json!({
            "method": "POST",
            "url": format!("http://{address}/api"),
            "headers": {"Content-Type": "text/plain"},
            "body": "abc",
            "original_request_id": 1,
            "manualPipeline": {"encryptGraphId": "g-enc"}
        }))
        .await
        .unwrap_err();
    // 已发网失败：不带本地阻止前缀，记录的是线上密文。
    assert!(
        !error.starts_with(MANUAL_PIPELINE_BLOCKED_PREFIX),
        "{error}"
    );
    assert!(!error.contains("abc"), "{error}");
    let history = service.history(10, 0).await.unwrap();
    assert_eq!(history.len(), 1);
    assert_eq!(history[0].body, STANDARD.encode(b"YWJj"));
    assert!(!history[0].success);
    assert_eq!(replay_rows(&db).await, 1);
}
