//! raw 模板 runner 测试（验证/端到端）。

use std::sync::{Arc, Mutex};

use serde_json::Value;

use crate::dto::AttackType;
use crate::events::EventSink;

use super::runner::validate_and_expand;
use super::runner_tests::tests::{
    config, position, replay_stub, scope_stub, simple_set, wait_for_finished,
};
use super::IntruderRunner;

#[test]
fn validates_raw_template_positions() {
    let template = "GET http://example.com/?a=1\nHost: example.com\n\n";
    let mut cfg = config(AttackType::Sniper, vec![simple_set(&["x"])]);
    cfg.template_text = Some(template.to_string());
    cfg.positions = vec![position("raw", 0, 3)];
    assert!(validate_and_expand(&cfg).is_ok());

    cfg.positions = vec![position("url", 0, 1)];
    assert!(validate_and_expand(&cfg).is_err());

    cfg.positions = vec![position("raw", 0, template.len() + 1)];
    assert!(validate_and_expand(&cfg).is_err());

    cfg.positions = vec![position("raw", 0, 5), position("raw", 3, 8)];
    assert!(validate_and_expand(&cfg).is_err());

    cfg.template_text = Some("GET /relative\n\n".to_string());
    cfg.positions = vec![position("raw", 0, 3)];
    assert!(validate_and_expand(&cfg).is_err());

    cfg.template_text = None;
    cfg.positions = vec![position("raw", 0, 3)];
    assert!(validate_and_expand(&cfg).is_err());
}

#[test]
fn rejects_raw_position_on_non_char_boundary() {
    let template = "GET http://example.com/?q=é\n\n";
    let mut cfg = config(AttackType::Sniper, vec![simple_set(&["x"])]);
    cfg.template_text = Some(template.to_string());
    let start = template.find('é').unwrap();
    cfg.positions = vec![position("raw", start + 1, start + 2)];
    let error = validate_and_expand(&cfg).unwrap_err();
    assert!(error.contains("字符边界"), "{error}");
}

#[tokio::test]
async fn runs_raw_template_header_name_attack_against_stub_server() {
    let received: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    {
        let received = Arc::clone(&received);
        tokio::spawn(async move {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                let received = Arc::clone(&received);
                tokio::spawn(async move {
                    use tokio::io::{AsyncReadExt, AsyncWriteExt};
                    let mut buffer = vec![0u8; 4096];
                    let count = socket.read(&mut buffer).await.unwrap_or(0);
                    received
                        .lock()
                        .unwrap()
                        .push(String::from_utf8_lossy(&buffer[..count]).to_string());
                    let _ = socket
                        .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
                        .await;
                });
            }
        });
    }

    let events: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
    let sink: EventSink = {
        let events = Arc::clone(&events);
        Arc::new(move |name, payload| events.lock().unwrap().push((name.to_string(), payload)))
    };
    let runner = IntruderRunner::new(replay_stub(), scope_stub(), sink);
    let template = format!("GET http://{addr}/\nUser-Agent: Dingdong\n\n");
    let start = template.find("User-Agent").unwrap();
    let mut cfg = config(AttackType::Sniper, vec![simple_set(&["X-Test"])]);
    cfg.template_text = Some(template);
    cfg.positions = vec![position("raw", start, start + "User-Agent".len())];
    runner.run(cfg).unwrap();

    wait_for_finished(&events, 15).await;
    let collected = received.lock().unwrap();
    let normalized: Vec<String> = collected
        .iter()
        .map(|request| request.to_ascii_lowercase())
        .collect();
    assert!(
        normalized
            .iter()
            .any(|request| request.contains("x-test: dingdong\r\n")),
        "raw 变体请求头名称未替换: {collected:?}"
    );
    assert!(
        normalized
            .iter()
            .any(|request| request.contains("user-agent: dingdong\r\n")),
        "baseline 未使用模板: {collected:?}"
    );
}
