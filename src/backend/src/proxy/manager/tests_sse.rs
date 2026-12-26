use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::db::Db;

use super::tests_behavior::test_manager_with_settings;
use crate::proxy::config::ListenerConfig;

fn proxy_client(port: u16) -> reqwest::Client {
    let proxy = reqwest::Proxy::all(format!("http://127.0.0.1:{port}")).unwrap();
    reqwest::Client::builder()
        .no_proxy()
        .proxy(proxy)
        .build()
        .unwrap()
}

fn localhost() -> IpAddr {
    "127.0.0.1".parse().unwrap()
}

async fn wait_stored_body(db: &Db, path: &str, needle_base64: &str) {
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        let rows = db.get_requests(10, 0).await.unwrap();
        if let Some(row) = rows.iter().find(|row| row.path == path) {
            if let Some(detail) = db.get_request(row.id).await.unwrap() {
                if let Some(stored) = detail.response {
                    assert!(
                        stored.body.contains(needle_base64),
                        "stored body missing {needle_base64}: {}",
                        stored.body
                    );
                    return;
                }
            }
        }
        assert!(
            Instant::now() < deadline,
            "SSE body for {path} not persisted"
        );
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

#[tokio::test]
async fn sse_streams_without_rules_and_persists() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let gate = Arc::new(tokio::sync::Notify::new());
    let origin_gate = Arc::clone(&gate);
    tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: Text/Event-Stream; charset=utf-8\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n",
            )
            .await
            .unwrap();
        // 等客户端先收到 event1 再发 event2：若被全量缓冲，客户端将永远收不到首块。
        let _ = tokio::time::timeout(Duration::from_secs(5), origin_gate.notified()).await;
        let _ = socket.write_all(b"6\r\nevent2\r\n0\r\n\r\n").await;
        let _ = socket.shutdown().await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = true;
        settings.http.streaming.rules.clear();
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let mut response = client
        .get(format!("http://127.0.0.1:{origin_port}/events"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    let first = tokio::time::timeout(Duration::from_secs(2), response.chunk())
        .await
        .expect("SSE first chunk must arrive before origin finishes")
        .unwrap()
        .expect("non-empty first chunk");
    assert_eq!(&first[..], b"event1");
    gate.notify_one();
    let mut rest = first.to_vec();
    while let Ok(Ok(Some(chunk))) =
        tokio::time::timeout(Duration::from_secs(2), response.chunk()).await
    {
        rest.extend_from_slice(&chunk);
    }
    assert!(String::from_utf8_lossy(&rest).contains("event2"));
    wait_stored_body(&db, "/events", "ZXZlbnQx").await;
    wait_stored_body(&db, "/events", "ZXZlbnQy").await;

    manager.stop().await.unwrap();
}

#[tokio::test]
async fn sse_client_disconnect_persists_partial_stream() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    let gate = Arc::new(tokio::sync::Notify::new());
    let origin_gate = Arc::clone(&gate);
    tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n",
            )
            .await
            .unwrap();
        // 客户端提前断开后 origin 仍长时间不结束：只能靠 TeeStream Drop 触发部分落库。
        let _ = tokio::time::timeout(Duration::from_secs(20), origin_gate.notified()).await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = true;
        settings.http.streaming.rules.clear();
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let mut response = client
        .get(format!("http://127.0.0.1:{origin_port}/partial"))
        .send()
        .await
        .unwrap();
    let first = tokio::time::timeout(Duration::from_secs(2), response.chunk())
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    assert_eq!(&first[..], b"event1");
    drop(response);
    gate.notify_one();
    wait_stored_body(&db, "/partial", "ZXZlbnQx").await;

    manager.stop().await.unwrap();
}

#[tokio::test]
async fn sse_without_rules_ignores_open_ended_idle_timeout() {
    let temp = tempfile::tempdir().unwrap();
    let db = Db::new(temp.path().join("data").join("dingdong.db")).unwrap();
    let origin = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let origin_port = origin.local_addr().unwrap().port();
    tokio::spawn(async move {
        let (mut socket, _) = origin.accept().await.unwrap();
        let mut buffer = [0u8; 4096];
        let _ = socket.read(&mut buffer).await;
        socket
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nevent1\r\n",
            )
            .await
            .unwrap();
        // 块间空闲超过 Open-ended 超时（1s）：仅 SSE 自动命中时不应被截断。
        tokio::time::sleep(Duration::from_millis(1500)).await;
        let _ = socket.write_all(b"6\r\nevent2\r\n0\r\n\r\n").await;
        let _ = socket.shutdown().await;
    });
    let manager = test_manager_with_settings(&temp, |settings| {
        settings.http.streaming.store_responses = true;
        settings.http.streaming.rules.clear();
        settings.connections.timeouts.open_ended = 1;
    });
    let status = manager
        .start_for_test(vec![ListenerConfig {
            host: localhost(),
            port: 0,
        }])
        .await
        .unwrap();
    let client = proxy_client(status.port);
    let mut response = client
        .get(format!("http://127.0.0.1:{origin_port}/slow-events"))
        .send()
        .await
        .unwrap();
    let first = tokio::time::timeout(Duration::from_secs(2), response.chunk())
        .await
        .expect("SSE first chunk must arrive")
        .unwrap()
        .expect("non-empty first chunk");
    assert_eq!(&first[..], b"event1");
    let mut rest = Vec::new();
    let deadline = Instant::now() + Duration::from_secs(5);
    while Instant::now() < deadline {
        match tokio::time::timeout(Duration::from_millis(500), response.chunk()).await {
            Ok(Ok(Some(chunk))) => rest.extend_from_slice(&chunk),
            Ok(_) => break,
            Err(_) => continue,
        }
    }
    assert!(
        String::from_utf8_lossy(&rest).contains("event2"),
        "auto-detected SSE must not be cut by open-ended idle timeout: {:?}",
        String::from_utf8_lossy(&rest)
    );
    wait_stored_body(&db, "/slow-events", "ZXZlbnQx").await;
    wait_stored_body(&db, "/slow-events", "ZXZlbnQy").await;
    manager.stop().await.unwrap();
}
