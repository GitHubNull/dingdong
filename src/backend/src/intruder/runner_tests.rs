//! runner.rs 的测试（行数门禁拆分）。

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    use serde_json::{json, Value};
    use tokio::time::{sleep, Instant};

    use super::super::runner::*;
    use super::super::variant_apply;
    use crate::dto::intruder::{DelayMode, GrepConfig, ResourcePool};
    use crate::dto::intruder_settings::{
        AttackResultsConfig, ErrorHandlingConfig, RequestHeadersConfig,
    };
    use crate::dto::{
        AttackType, AutoPauseConfig, GrepPayloadsConfig, HttpConfig, IntruderBaseRequest,
        IntruderPosition, IntruderRunConfig, PayloadKind, PayloadSetConfig, RedirectsConfig,
    };
    use crate::events::{EventSink, INTRUDER_FINISHED, INTRUDER_PROGRESS};
    use crate::replay::ReplayService;

    pub(crate) fn runner(
        replay: Arc<ReplayService>,
        scope: Arc<crate::scope::ScopeStore>,
        emit: EventSink,
    ) -> Arc<IntruderRunner> {
        Arc::new(IntruderRunner::new(replay, scope, emit))
    }

    pub(crate) fn config(attack: AttackType, sets: Vec<PayloadSetConfig>) -> IntruderRunConfig {
        IntruderRunConfig {
            attack_id: "test".to_string(),
            attack_type: attack,
            base_request: IntruderBaseRequest {
                method: "GET".to_string(),
                url: "http://example.com/?a=1".to_string(),
                headers: HashMap::from([("Cookie".to_string(), "sid=abc".to_string())]),
                body: String::new(),
                body_base64: None,
            },
            template_text: None,
            positions: Vec::new(),
            payload_sets: sets,
            resource_pool: ResourcePool {
                name: None,
                concurrency: 1,
                delay_ms: 0,
                delay_mode: DelayMode::Fixed,
                increment_step_ms: 0,
                auto_throttle: false,
                throttle_statuses: Vec::new(),
            },
            grep: GrepConfig::default(),
            request_headers: RequestHeadersConfig::default(),
            error_handling: ErrorHandlingConfig::default(),
            attack_results: AttackResultsConfig::default(),
            auto_pause: AutoPauseConfig::default(),
            grep_payloads: GrepPayloadsConfig::default(),
            redirects: RedirectsConfig::default(),
            http: HttpConfig::default(),
        }
    }

    pub(crate) fn simple_set(items: &[&str]) -> PayloadSetConfig {
        PayloadSetConfig {
            kind: PayloadKind::SimpleList,
            config: json!({ "items": items }),
            processing: Vec::new(),
            url_encode_chars: None,
        }
    }

    pub(crate) fn position(field: &str, start: usize, end: usize) -> IntruderPosition {
        IntruderPosition {
            field: field.to_string(),
            start,
            end,
        }
    }

    #[test]
    fn validates_attack_shape() {
        let mut cfg = config(AttackType::Sniper, vec![simple_set(&["x"])]);
        assert!(validate_and_expand(&cfg).is_err());

        cfg.positions = vec![position("url", 0, 1)];
        assert!(validate_and_expand(&cfg).is_ok());

        let pitchfork_missing = config(AttackType::Pitchfork, vec![simple_set(&["x"])]);
        assert!(validate_and_expand(&pitchfork_missing).is_err());
    }

    #[test]
    fn enforces_attack_total_cap() {
        let numbers = PayloadSetConfig {
            kind: PayloadKind::Numbers,
            config: json!({ "from": 1, "to": 500, "step": 1 }),
            processing: Vec::new(),
            url_encode_chars: None,
        };
        // cluster bomb：500 × 500 = 250,000 > 200,000 上限。
        let mut cfg = config(AttackType::ClusterBomb, vec![numbers.clone(), numbers]);
        cfg.positions = vec![position("url", 0, 1), position("url", 2, 3)];
        let runner = IntruderRunner::new(replay_stub(), scope_stub(), sink_stub());
        let result = runner.run(cfg);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("超过上限"));
    }

    #[test]
    fn applies_variant_to_url_and_header() {
        let base = IntruderBaseRequest {
            method: "GET".to_string(),
            url: "http://example.com/?a=1&b=2".to_string(),
            headers: HashMap::from([("Cookie".to_string(), "sid=abcdef".to_string())]),
            body: "body!".to_string(),
            body_base64: None,
        };
        let positions = vec![
            position("url", 22, 23),
            position("header:cookie", 4, 10),
            position("body", 0, 4),
        ];
        let variant = vec![
            (0usize, "9".to_string()),
            (1usize, "xyz".to_string()),
            (2usize, "text".to_string()),
        ];
        let value = variant_apply::apply_variant(&base, &positions, &variant).unwrap();
        assert_eq!(
            value.get("url").and_then(Value::as_str),
            Some("http://example.com/?a=9&b=2")
        );
        let headers = value.get("headers").unwrap();
        assert_eq!(
            headers.get("Cookie").and_then(Value::as_str),
            Some("sid=xyz")
        );
        let body = STANDARD
            .decode(value.get("body_base64").and_then(Value::as_str).unwrap())
            .unwrap();
        assert_eq!(body, b"text!");
    }

    #[tokio::test]
    async fn runs_sniper_attack_against_stub_server() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                tokio::spawn(async move {
                    use tokio::io::{AsyncReadExt, AsyncWriteExt};
                    let mut buffer = vec![0u8; 4096];
                    let _ = socket.read(&mut buffer).await;
                    let _ = socket
                        .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
                        .await;
                });
            }
        });

        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = IntruderRunner::new(replay_stub(), scope_stub(), sink);
        let mut cfg = config(AttackType::Sniper, vec![simple_set(&["1", "2", "3"])]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![position("url", mark, mark + 1)];
        runner.run(cfg).unwrap();

        wait_for_finished(&events, 15).await;
        let collected = events.lock().unwrap();
        let finished = collected
            .iter()
            .find(|(name, _)| name == INTRUDER_FINISHED)
            .map(|(_, payload)| payload.clone())
            .unwrap();
        assert_eq!(
            finished.get("reason").and_then(Value::as_str),
            Some("completed")
        );
        // 默认开启 baseline：total = 3 变体 + 1 baseline。
        assert_eq!(finished.get("total").and_then(Value::as_u64), Some(4));
        let mut rows: Vec<Value> = Vec::new();
        for (_, payload) in collected
            .iter()
            .filter(|(name, _)| name == INTRUDER_PROGRESS)
        {
            rows.extend(
                payload
                    .get("results")
                    .and_then(Value::as_array)
                    .unwrap()
                    .clone(),
            );
        }
        assert_eq!(rows.len(), 4);
        let mut indices: Vec<u64> = rows
            .iter()
            .filter_map(|row| row.get("index").and_then(Value::as_u64))
            .collect();
        indices.sort_unstable();
        assert_eq!(indices, vec![0, 1, 2, 3]);
        let baseline = rows
            .iter()
            .find(|row| row.get("isBaseline").and_then(Value::as_bool) == Some(true))
            .expect("baseline 行");
        assert_eq!(baseline.get("index").and_then(Value::as_u64), Some(0));
        assert!(baseline
            .get("payloads")
            .and_then(Value::as_array)
            .is_some_and(|payloads| payloads.is_empty()));
        assert!(rows
            .iter()
            .all(|row| row.get("statusCode").and_then(Value::as_u64) == Some(200)));
    }

    #[tokio::test]
    async fn stop_finishes_with_stopped_reason() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                tokio::spawn(async move {
                    use tokio::io::{AsyncReadExt, AsyncWriteExt};
                    let mut buffer = vec![0u8; 4096];
                    let _ = socket.read(&mut buffer).await;
                    tokio::time::sleep(Duration::from_millis(200)).await;
                    let _ = socket
                        .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
                        .await;
                });
            }
        });

        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = IntruderRunner::new(replay_stub(), scope_stub(), sink);
        let numbers = PayloadSetConfig {
            kind: PayloadKind::Numbers,
            config: json!({ "from": 1, "to": 50, "step": 1 }),
            processing: Vec::new(),
            url_encode_chars: None,
        };
        let mut cfg = config(AttackType::Sniper, vec![numbers]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![position("url", mark, mark + 1)];
        cfg.resource_pool.concurrency = 1;
        runner.run(cfg).unwrap();
        runner.stop("test").unwrap();

        wait_for_finished(&events, 20).await;
        let collected = events.lock().unwrap();
        let finished = collected
            .iter()
            .find(|(name, _)| name == INTRUDER_FINISHED)
            .map(|(_, payload)| payload.clone())
            .unwrap();
        assert_eq!(
            finished.get("reason").and_then(Value::as_str),
            Some("stopped")
        );
        assert_eq!(finished.get("total").and_then(Value::as_u64), Some(51));
    }

    pub(crate) async fn wait_for_finished(
        events: &Arc<Mutex<Vec<(String, Value)>>>,
        timeout_secs: u64,
    ) {
        let deadline = Instant::now() + Duration::from_secs(timeout_secs);
        loop {
            {
                let collected = events.lock().unwrap();
                if collected.iter().any(|(name, _)| name == INTRUDER_FINISHED) {
                    return;
                }
            }
            if Instant::now() > deadline {
                panic!("timed out waiting for intruder:finished");
            }
            sleep(Duration::from_millis(50)).await;
        }
    }

    pub(crate) fn replay_stub() -> Arc<ReplayService> {
        let temp = tempfile::tempdir().unwrap();
        let db = crate::db::Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
        let sink: EventSink = Arc::new(|_: &'static str, _: Value| {});
        let plugins =
            Arc::new(crate::plugin::PluginRuntime::new(&temp.path().join("config"), sink).unwrap());
        let network = Arc::new(
            crate::network::NetworkState::new(
                crate::network::NetworkConfigStore::load(
                    temp.path().join("config").join("network.yaml"),
                ),
                Arc::new(|_: &'static str, _: Value| {}),
            )
            .unwrap(),
        );
        Arc::new(ReplayService::new(
            db,
            plugins,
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
            Arc::new(crate::pipeline::PipelineService::new(
                None,
                std::env::temp_dir().join("dingdong-pipeline-test-cache"),
                None,
            )),
            Arc::new(|_: &'static str, _: Value| {}),
        ))
    }

    pub(crate) fn sink_stub() -> EventSink {
        Arc::new(|_: &'static str, _: Value| {})
    }

    pub(crate) fn scope_stub() -> Arc<crate::scope::ScopeStore> {
        let temp = tempfile::tempdir().unwrap();
        Arc::new(crate::scope::ScopeStore::load(
            temp.path().join("scope.yaml"),
        ))
    }
}
