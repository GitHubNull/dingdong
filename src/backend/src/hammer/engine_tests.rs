//! engine.rs 单测：本地 tokio 迷你 HTTP/1.1 服务器验证管道顺序、排空停止与超时。

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::Notify;

use super::engine::{self, EngineConfig, EngineResult, EngineRun, QueuedRequest};
use super::request::HammerRequest;
use crate::network::tls::verifier::SeenCertStore;

/// 顺序响应服务器：解析请求（含正文，保留管道剩余字节），响应体回显请求路径。
/// delay 为每个响应前的模拟处理耗时；gate 非空时先等其放行（watch 闩锁）再响应。
async fn start_path_echo_server(
    delay: Duration,
    gate: Option<tokio::sync::watch::Sender<bool>>,
) -> (u16, Arc<AtomicUsize>, Arc<Notify>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    let counter = Arc::new(AtomicUsize::new(0));
    let shutdown = Arc::new(Notify::new());
    let counter_clone = Arc::clone(&counter);
    let shutdown_clone = Arc::clone(&shutdown);
    tokio::spawn(async move {
        loop {
            let accept = tokio::select! {
                result = listener.accept() => result,
                _ = shutdown_clone.notified() => return,
            };
            let (stream, _) = match accept {
                Ok(pair) => pair,
                Err(_) => continue,
            };
            let counter = Arc::clone(&counter_clone);
            let shutdown = Arc::clone(&shutdown_clone);
            let gate = gate.as_ref().map(|sender| sender.subscribe());
            tokio::spawn(async move {
                let mut stream = stream;
                let mut buf: Vec<u8> = Vec::with_capacity(4096);
                let mut chunk = [0u8; 4096];
                loop {
                    let parsed = tokio::select! {
                        parsed = parse_one_request(&mut stream, &mut buf, &mut chunk) => parsed,
                        _ = shutdown.notified() => return,
                    };
                    let path = match parsed {
                        Ok(Some(path)) => path,
                        _ => return,
                    };
                    counter.fetch_add(1, Ordering::Relaxed);
                    if let Some(mut gate) = gate.clone() {
                        // watch 闩锁：放行后当前与后续请求都不再等待。
                        if !*gate.borrow() {
                            let _ = gate.changed().await;
                        }
                    }
                    if !delay.is_zero() {
                        tokio::time::sleep(delay).await;
                    }
                    let body = format!("echo:{path}");
                    let response = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{body}",
                        body.len()
                    );
                    if stream.write_all(response.as_bytes()).await.is_err() {
                        return;
                    }
                }
            });
        }
    });
    (port, counter, shutdown)
}

/// 从 buf 解析一条完整请求（必要时继续读 socket），消耗已用字节，保留管道剩余。
async fn parse_one_request(
    stream: &mut tokio::net::TcpStream,
    buf: &mut Vec<u8>,
    chunk: &mut [u8; 4096],
) -> std::io::Result<Option<String>> {
    let header_end = loop {
        if let Some(pos) = find_subslice(buf, b"\r\n\r\n") {
            break pos + 4;
        }
        let read = stream.read(chunk).await?;
        if read == 0 {
            return Ok(None);
        }
        buf.extend_from_slice(&chunk[..read]);
        if buf.len() > 64 * 1024 {
            return Ok(None);
        }
    };
    let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
    let mut lines = head.split("\r\n");
    let request_line = lines.next().unwrap_or("");
    let path = request_line.split(' ').nth(1).unwrap_or("/").to_string();
    let content_length = lines
        .filter_map(|line| line.split_once(':'))
        .find(|(k, _)| k.trim().eq_ignore_ascii_case("content-length"))
        .and_then(|(_, v)| v.trim().parse::<usize>().ok())
        .unwrap_or(0);
    while buf.len() < header_end + content_length {
        let read = stream.read(chunk).await?;
        if read == 0 {
            return Ok(None);
        }
        buf.extend_from_slice(&chunk[..read]);
    }
    buf.drain(..header_end + content_length);
    Ok(Some(path))
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

fn test_request(id: u64, path: &str) -> QueuedRequest {
    QueuedRequest {
        id,
        request: HammerRequest {
            method: "GET".to_string(),
            url: path.to_string(),
            headers: vec![("Host".to_string(), "127.0.0.1".to_string())],
            body: Vec::new(),
            raw: format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"),
        },
        callback: false,
    }
}

async fn collect_rows(run: &mut EngineRun) -> Vec<EngineResult> {
    let mut rows = Vec::new();
    while let Some(row) = run.results.recv().await {
        rows.push(row);
    }
    rows
}

#[tokio::test]
async fn processes_queued_requests_and_drains_on_close() {
    let (port, counter, shutdown) = start_path_echo_server(Duration::ZERO, None).await;
    let cfg = EngineConfig {
        concurrency: 3,
        port: Some(port),
        ..Default::default()
    };
    let mut run = engine::start(cfg, "127.0.0.1".to_string(), Arc::new(SeenCertStore::new()))
        .await
        .expect("engine starts");
    for id in 0..12 {
        run.try_enqueue(test_request(id, &format!("/r{id}")))
            .expect("enqueue");
    }
    run.close_queue();
    let mut rows = collect_rows(&mut run).await;
    run.done.await.expect("workers finish");
    shutdown.notify_waiters();

    rows.sort_by_key(|row| row.req_id);
    assert_eq!(rows.len(), 12);
    for (id, row) in rows.iter().enumerate() {
        assert_eq!(row.req_id, id as u64);
        assert_eq!(row.status, 200, "row {id}: {:?}", row.error);
        assert!(row.raw_response.contains(&format!("/r{id}")));
    }
    assert_eq!(counter.load(Ordering::Relaxed), 12);
}

#[tokio::test]
async fn pipelines_batch_in_request_order_on_one_connection() {
    let (port, counter, shutdown) = start_path_echo_server(Duration::from_millis(5), None).await;
    let cfg = EngineConfig {
        concurrency: 1,
        pipeline: 5,
        timeout: Duration::from_secs(5),
        port: Some(port),
        ..Default::default()
    };
    let mut run = engine::start(cfg, "127.0.0.1".to_string(), Arc::new(SeenCertStore::new()))
        .await
        .expect("engine starts");
    for id in 0..8 {
        run.try_enqueue(test_request(id, &format!("/p{id}")))
            .expect("enqueue");
    }
    run.close_queue();
    let mut rows = collect_rows(&mut run).await;
    run.done.await.expect("workers finish");
    shutdown.notify_waiters();

    rows.sort_by_key(|row| row.req_id);
    assert_eq!(rows.len(), 8);
    for (id, row) in rows.iter().enumerate() {
        assert_eq!(row.status, 200, "row {id}: {:?}", row.error);
        assert!(row.raw_response.contains(&format!("/p{id}")));
    }
    assert_eq!(counter.load(Ordering::Relaxed), 8);
}

#[tokio::test]
async fn times_out_unresponsive_server() {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    let hold = Arc::new(tokio::sync::Mutex::new(Vec::new()));
    // 接受连接但永不读响应：hold 住 socket 防关闭。
    tokio::spawn(async move {
        loop {
            if let Ok((stream, _)) = listener.accept().await {
                hold.lock().await.push(stream);
            }
        }
    });
    let cfg = EngineConfig {
        concurrency: 1,
        timeout: Duration::from_millis(80),
        port: Some(port),
        ..Default::default()
    };
    let mut run = engine::start(cfg, "127.0.0.1".to_string(), Arc::new(SeenCertStore::new()))
        .await
        .expect("engine starts");
    run.try_enqueue(test_request(0, "/slow")).expect("enqueue");
    run.close_queue();
    let rows = collect_rows(&mut run).await;
    run.done.await.expect("workers finish");

    assert_eq!(rows.len(), 1);
    let error = rows[0].error.clone().unwrap_or_default();
    assert!(error.contains("timed out"), "unexpected: {error}");
}

#[tokio::test]
async fn rejects_enqueue_when_queue_full() {
    let (gate_tx, _gate_rx) = tokio::sync::watch::channel(false);
    // 闸门服务器：第一个请求读走后不响应，worker 卡在读取上，队列保持满。
    let (port, _counter, shutdown) =
        start_path_echo_server(Duration::ZERO, Some(gate_tx.clone())).await;
    let cfg = EngineConfig {
        concurrency: 1,
        pipeline: 1,
        timeout: Duration::from_secs(30),
        port: Some(port),
        ..Default::default()
    };
    let mut run = engine::start(cfg, "127.0.0.1".to_string(), Arc::new(SeenCertStore::new()))
        .await
        .expect("engine starts");
    // 先放 1 个请求被 worker 取走并卡在闸门，队列空出后再灌满容量。
    run.try_enqueue(test_request(0, "/first")).expect("enqueue");
    while run.depth() > 0 {
        tokio::time::sleep(Duration::from_millis(2)).await;
    }
    let capacity = 10_000u64;
    for id in 1..=capacity {
        run.try_enqueue(test_request(id, "/f")).expect("enqueue");
    }
    let overflow = run.try_enqueue(test_request(capacity + 1, "/overflow"));
    assert!(overflow.is_err());
    run.close_queue();
    let _ = gate_tx.send(true);
    let rows = collect_rows(&mut run).await;
    run.done.await.expect("workers finish");
    shutdown.notify_waiters();
    assert_eq!(rows.len() as u64, capacity + 1);
}
