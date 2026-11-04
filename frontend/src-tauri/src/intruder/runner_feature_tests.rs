//! runner 新能力集成测试：重试 / auto-pause / 重定向 / store requests（行数门禁拆分）。

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    use serde_json::Value;

    use super::super::runner_tests::tests as shared;
    use crate::dto::intruder_settings::AutoPauseConfig;
    use crate::dto::{AttackType, RedirectsConfig};
    use crate::events::{EventSink, INTRUDER_PROGRESS};

    /// 起一个逐连接回调的 HTTP stub，返回 (addr, join_handle)。
    async fn stub_server<F>(handler: F) -> (std::net::SocketAddr, tokio::task::JoinHandle<()>)
    where
        F: Fn(usize) -> Vec<u8> + Send + 'static,
    {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            let mut count = 0usize;
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                count += 1;
                let response = handler(count);
                tokio::spawn(async move {
                    use tokio::io::{AsyncReadExt, AsyncWriteExt};
                    let mut buffer = vec![0u8; 4096];
                    let _ = socket.read(&mut buffer).await;
                    let _ = socket.write_all(&response).await;
                });
            }
        });
        (addr, handle)
    }

    async fn collect_rows(events: &Arc<Mutex<Vec<(String, Value)>>>) -> Vec<Value> {
        let collected = events.lock().unwrap();
        let mut rows = Vec::new();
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
        rows
    }

    #[tokio::test]
    async fn retry_recovers_from_transient_failure() {
        let (addr, _handle) = stub_server(|count| {
            if count == 2 {
                // 第 2 个连接（baseline 成功后的首个变体）直接断连，迫使重试。
                Vec::new()
            } else {
                b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_vec()
            }
        })
        .await;
        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = shared::runner(shared::replay_stub(), shared::scope_stub(), sink);
        let mut cfg = shared::config(AttackType::Sniper, vec![shared::simple_set(&["1"])]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![shared::position("url", mark, mark + 1)];
        cfg.error_handling.retries = 2;
        cfg.error_handling.retry_pause_ms = 50;
        runner.run(cfg).unwrap();

        shared::wait_for_finished(&events, 15).await;
        let rows = collect_rows(&events).await;
        let variant = rows
            .iter()
            .find(|row| row.get("index").and_then(Value::as_u64) == Some(1))
            .expect("变体行");
        assert_eq!(variant.get("statusCode").and_then(Value::as_u64), Some(200));
        assert!(variant.get("error").is_none());
    }

    #[tokio::test]
    async fn auto_pause_flags_matching_row() {
        let (addr, _handle) =
            stub_server(|_| b"HTTP/1.1 200 OK\r\nContent-Length: 9\r\n\r\nboom page".to_vec())
                .await;
        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = shared::runner(shared::replay_stub(), shared::scope_stub(), sink);
        let mut cfg = shared::config(AttackType::Sniper, vec![shared::simple_set(&["1", "2"])]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![shared::position("url", mark, mark + 1)];
        cfg.auto_pause = AutoPauseConfig {
            enabled: true,
            mode: crate::dto::AutoPauseMode::Appears,
            expressions: vec!["boom".to_string()],
            match_type: crate::dto::MatchKind::SimpleString,
            case_sensitive: false,
        };
        // auto-pause 命中后攻击挂起，需恢复才能跑完。
        let watcher_runner = Arc::clone(&runner);
        let watcher_events = Arc::clone(&events);
        let watcher = tokio::spawn(async move {
            loop {
                {
                    let collected = watcher_events.lock().unwrap();
                    let paused = collected.iter().any(|(name, payload)| {
                        name == INTRUDER_PROGRESS
                            && payload
                                .get("results")
                                .and_then(Value::as_array)
                                .is_some_and(|rows| {
                                    rows.iter().any(|row| {
                                        row.get("autoPause").and_then(Value::as_bool) == Some(true)
                                    })
                                })
                    });
                    if paused {
                        let _ = watcher_runner.resume("test");
                        break;
                    }
                }
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
        });
        runner.run(cfg).unwrap();

        shared::wait_for_finished(&events, 15).await;
        watcher.await.unwrap();
        let rows = collect_rows(&events).await;
        assert!(rows
            .iter()
            .any(|row| row.get("autoPause").and_then(Value::as_bool) == Some(true)));
    }

    #[tokio::test]
    async fn never_redirect_keeps_302_status() {
        let (addr, _handle) = stub_server(|_| {
            b"HTTP/1.1 302 Found\r\nLocation: /elsewhere\r\nContent-Length: 0\r\n\r\n".to_vec()
        })
        .await;
        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = shared::runner(shared::replay_stub(), shared::scope_stub(), sink);
        let mut cfg = shared::config(AttackType::Sniper, vec![shared::simple_set(&["1"])]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![shared::position("url", mark, mark + 1)];
        cfg.redirects = RedirectsConfig {
            policy: crate::dto::RedirectPolicyKind::Never,
            process_cookies: false,
        };
        runner.run(cfg).unwrap();

        shared::wait_for_finished(&events, 15).await;
        let rows = collect_rows(&events).await;
        let variant = rows
            .iter()
            .find(|row| row.get("index").and_then(Value::as_u64) == Some(1))
            .expect("变体行");
        assert_eq!(variant.get("statusCode").and_then(Value::as_u64), Some(302));
    }

    #[tokio::test]
    async fn store_requests_includes_request_text() {
        let (addr, _handle) =
            stub_server(|_| b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_vec()).await;
        let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink: EventSink = {
            let events = Arc::clone(&events);
            Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
        };
        let runner = shared::runner(shared::replay_stub(), shared::scope_stub(), sink);
        let mut cfg = shared::config(AttackType::Sniper, vec![shared::simple_set(&["9"])]);
        cfg.base_request.url = format!("http://{addr}/?a=x");
        let mark = cfg.base_request.url.len() - 1;
        cfg.positions = vec![shared::position("url", mark, mark + 1)];
        cfg.attack_results.store_requests = true;
        runner.run(cfg).unwrap();

        shared::wait_for_finished(&events, 15).await;
        let rows = collect_rows(&events).await;
        let variant = rows
            .iter()
            .find(|row| row.get("index").and_then(Value::as_u64) == Some(1))
            .expect("变体行");
        let encoded = variant
            .get("requestBase64")
            .and_then(Value::as_str)
            .expect("requestBase64");
        let text = String::from_utf8(STANDARD.decode(encoded).unwrap()).unwrap();
        assert!(text.starts_with("GET /?a=9 HTTP/1.1"));
        assert!(text.contains("Host:"));
    }
}
