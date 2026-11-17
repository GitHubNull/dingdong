//! service.rs 端到端单测：真实 go 编译 + 本地回声服务器跑通
//! 「编译 → 引擎 → 脚本宿主 → 回调标记 → finished 统计」全链路。
//! 环境无 go 时整体跳过（与模板编译冒烟同一口径）。

use std::collections::HashMap;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::Value;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::service::{HammerService, HammerStartParams};
use crate::events::{HAMMER_FINISHED, HAMMER_ISSUE, HAMMER_PROGRESS, HAMMER_STATUS_CHANGED};

fn go_available() -> bool {
    Command::new("go")
        .arg("version")
        .env("GOPROXY", "off")
        .env("GOTOOLCHAIN", "local")
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

async fn start_echo_server() -> (u16, Arc<Mutex<Vec<tokio::net::TcpStream>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    let hold = Arc::new(Mutex::new(Vec::new()));
    let hold_clone = Arc::clone(&hold);
    tokio::spawn(async move {
        loop {
            match listener.accept().await {
                Ok((mut stream, _)) => {
                    tokio::spawn(async move {
                        let mut buf = [0u8; 4096];
                        while let Ok(read) = stream.read(&mut buf).await {
                            if read == 0 {
                                return;
                            }
                            let text = String::from_utf8_lossy(&buf[..read]).to_string();
                            if !text.contains("\r\n\r\n") {
                                continue;
                            }
                            let path = text.split_whitespace().nth(1).unwrap_or("/").to_string();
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
                Err(_) => {
                    let _ = hold_clone;
                    return;
                }
            }
        }
    });
    (port, hold)
}

type EventLog = Arc<Mutex<Vec<(&'static str, Value)>>>;

fn event_sink(log: EventLog) -> crate::events::EventSink {
    Arc::new(move |name, payload| {
        let name: &'static str = Box::leak(name.to_string().into_boxed_str());
        log.lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push((name, payload));
    })
}

fn find_events(log: &EventLog, name: &str) -> Vec<Value> {
    log.lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .iter()
        .filter(|(event_name, _)| *event_name == name)
        .map(|(_, payload)| payload.clone())
        .collect()
}

fn wait_for(log: &EventLog, name: &str, timeout: Duration) -> Vec<Value> {
    let deadline = std::time::Instant::now() + timeout;
    loop {
        let found = find_events(log, name);
        if !found.is_empty() || std::time::Instant::now() > deadline {
            return found;
        }
        std::thread::sleep(Duration::from_millis(25));
    }
}

// wait_for 用 std::thread::sleep 轮询，必须多线程 runtime 才能同时推进 drive_run 任务。
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn service_runs_script_marks_rows_and_finishes() {
    if !go_available() {
        eprintln!("skipping hammer service test: go toolchain unavailable");
        return;
    }
    let (port, _hold) = start_echo_server().await;
    let log: EventLog = Arc::new(Mutex::new(Vec::new()));
    let service = HammerService::new(
        std::env::temp_dir().join("dingdong-hammer-service-test"),
        event_sink(Arc::clone(&log)),
    );

    let script = r#"
package main

import (
    "fmt"
    "hammer/hammer"
)

func Attack() {
    hammer.SetConcurrency(2)
    hammer.Log("attack started", 1)
    for i := 0; i < 4; i++ {
        req := hammer.BaseRequest()
        hammer.Queue(req, func(resp *hammer.Response) {
            if resp == nil || resp.StatusCode != 200 {
                hammer.MarkIssue("bad-status", resp)
                return
            }
            if string(resp.Body) != "" {
                resp.MarkColor = "green"
                resp.MarkNote = "body ok"
                hammer.MarkIssue("echo-body", resp)
            }
        })
    }
    _ = fmt.Sprintf
}
"#
    .to_string();

    let params = HammerStartParams {
        request_text: format!("GET /svc HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n"),
        script_text: script,
        protocol: "http".to_string(),
        port: Some(port),
    };
    service.start(params).await.expect("start hammer");

    let finished = wait_for(&log, HAMMER_FINISHED, Duration::from_secs(60));
    if finished.len() != 1 {
        let snapshot = log.lock().expect("log lock");
        panic!(
            "expected exactly one finished event, got {}: {snapshot:?}",
            finished.len()
        );
    }
    // 2 个 VU 各跑一遍 Attack()，每个 VU 排队 4 个请求 → 共 8 行。
    let summary = &finished[0];
    assert_eq!(summary["total"].as_u64().unwrap(), 8);
    assert_eq!(summary["success"].as_u64().unwrap(), 8);

    let progress = find_events(&log, HAMMER_PROGRESS);
    let mut result_rows = 0usize;
    let mut mark_rows = 0usize;
    for payload in &progress {
        for row in payload["rows"].as_array().cloned().unwrap_or_default() {
            match row["kind"].as_str().unwrap_or("") {
                "result" => result_rows += 1,
                "mark" => mark_rows += 1,
                other => panic!("unexpected row kind: {other}"),
            }
        }
    }
    assert_eq!(result_rows, 8, "progress rows: {progress:?}");
    // 每个 VU 的回调都会命中 echo-body 标记。
    assert!(mark_rows >= 2, "callback marks expected: {progress:?}");

    let issues = find_events(&log, HAMMER_ISSUE);
    assert!(
        !issues.is_empty(),
        "expected at least one issue event: {issues:?}"
    );
    let mut seen: HashMap<String, u64> = HashMap::new();
    for issue in &issues {
        let issue_type = issue["issueType"].as_str().unwrap_or("").to_string();
        *seen.entry(issue_type).or_insert(0) += 1;
    }
    assert!(
        seen.values().all(|count| *count == 1),
        "issues must be deduped by type: {seen:?}"
    );

    let status = find_events(&log, HAMMER_STATUS_CHANGED);
    assert_eq!(status.first().unwrap()["running"], true);
    assert_eq!(status.last().unwrap()["running"], false);
    assert!(!service.is_running().await);
}

// wait_for 用 std::thread::sleep 轮询，必须多线程 runtime 才能同时推进 drive_run 任务。
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn start_rejects_when_already_running() {
    if !go_available() {
        eprintln!("skipping hammer service test: go toolchain unavailable");
        return;
    }
    let log: EventLog = Arc::new(Mutex::new(Vec::new()));
    let service = HammerService::new(
        std::env::temp_dir().join("dingdong-hammer-service-test"),
        event_sink(Arc::clone(&log)),
    );
    // 占住一个端口不 accept：连接可建但无响应，Attack 挂起后走停止路径。
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    let script = r#"
package main

import "hammer/hammer"

func Attack() {
    hammer.SetConcurrency(1)
    select {}
}
"#
    .to_string();
    let params = HammerStartParams {
        request_text: format!("GET / HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n"),
        script_text: script,
        protocol: "http".to_string(),
        port: Some(port),
    };
    service.start(params).await.expect("start hammer");
    let again = HammerStartParams {
        request_text: format!("GET / HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n"),
        script_text: "package main\n".to_string(),
        protocol: "http".to_string(),
        port: Some(1),
    };
    let error = service
        .start(again)
        .await
        .expect_err("second start must fail");
    assert!(error.contains("运行"), "unexpected error: {error}");
    service.stop().await.expect("stop hammer");
    let _ = wait_for(&log, HAMMER_FINISHED, Duration::from_secs(30));
    assert!(!service.is_running().await);
}
