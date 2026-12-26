mod common;

use common::*;
use serde_json::{json, Value};

#[tokio::test(flavor = "multi_thread")]
async fn watch_streams_ndjson_and_sends_auth_frame() {
    let events = vec![
        json!({"event": "debug:ready", "payload": {}}),
        json!({"event": "request:captured", "payload": {"id": 1}}),
        json!({"event": "proxy:statusChanged", "payload": {"running": true}}),
    ];
    let server = start_ws_server(WsMode::Events(events)).await;
    let temp = tempfile::tempdir().unwrap();
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &server.endpoint,
            "--token",
            "ws-token",
            "watch",
            "--max",
            "2",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let lines: Vec<&str> = run.stdout.lines().collect();
    assert_eq!(lines.len(), 2, "stdout: {}", run.stdout);
    let first: Value = serde_json::from_str(lines[0]).unwrap();
    assert_eq!(first, json!({"event": "debug:ready", "payload": {}}));
    let second: Value = serde_json::from_str(lines[1]).unwrap();
    assert_eq!(second["event"], json!("request:captured"));
    assert_eq!(second["payload"]["id"], json!(1));
    let frames = server.auth_frames.lock().unwrap().clone();
    assert_eq!(frames, vec![json!({"type": "auth", "token": "ws-token"})]);
}

#[tokio::test(flavor = "multi_thread")]
async fn watch_filters_events_and_emits_only_matching() {
    let events = vec![
        json!({"event": "debug:ready", "payload": {}}),
        json!({"event": "response:captured", "payload": {"id": 2}}),
        json!({"event": "request:captured", "payload": {"id": 3}}),
        json!({"event": "proxy:statusChanged", "payload": {}}),
    ];
    let server = start_ws_server(WsMode::Events(events)).await;
    let temp = tempfile::tempdir().unwrap();
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &server.endpoint,
            "--token",
            "ws-token",
            "watch",
            "--event",
            "request:captured,response:captured",
            "--max",
            "2",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let lines: Vec<Value> = run
        .stdout
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert_eq!(lines.len(), 2, "stdout: {}", run.stdout);
    assert_eq!(lines[0]["event"], json!("response:captured"));
    assert_eq!(lines[1]["event"], json!("request:captured"));
}

#[tokio::test(flavor = "multi_thread")]
async fn watch_without_token_sends_empty_auth_frame() {
    let server = start_ws_server(WsMode::Events(vec![
        json!({"event": "debug:ready", "payload": {}}),
    ]))
    .await;
    let temp = tempfile::tempdir().unwrap();
    let run = run_cli(
        temp.path(),
        &["--endpoint", &server.endpoint, "watch", "--max", "1"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        run.stdout_json(),
        json!({"event": "debug:ready", "payload": {}})
    );
    let frames = server.auth_frames.lock().unwrap().clone();
    assert_eq!(frames, vec![json!({"type": "auth", "token": ""})]);
}

#[tokio::test(flavor = "multi_thread")]
async fn watch_auth_failures_exit_3() {
    let temp = tempfile::tempdir().unwrap();

    let server = start_ws_server(WsMode::CloseAfterAuth).await;
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &server.endpoint,
            "--token",
            "bad",
            "watch",
            "--max",
            "1",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 3, "stderr: {}", run.stderr);
    assert!(run.stdout.is_empty());
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("auth_failed"));
    let frames = server.auth_frames.lock().unwrap().clone();
    assert_eq!(frames, vec![json!({"type": "auth", "token": "bad"})]);

    let abrupt = start_ws_server(WsMode::CloseAbruptlyAfterAuth).await;
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &abrupt.endpoint,
            "--token",
            "bad",
            "watch",
            "--max",
            "1",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 3, "stderr: {}", run.stderr);
    assert_eq!(run.stderr_json()["error"]["code"], json!("auth_failed"));

    let rejected = start_ws_server(WsMode::RejectHandshake(401)).await;
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &rejected.endpoint,
            "--token",
            "bad",
            "watch",
            "--max",
            "1",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 3, "stderr: {}", run.stderr);
    assert_eq!(run.stderr_json()["error"]["code"], json!("unauthorized"));
}

#[tokio::test(flavor = "multi_thread")]
async fn watch_connection_failure_exit_4_and_max_zero() {
    let temp = tempfile::tempdir().unwrap();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    drop(listener);
    let endpoint = format!("http://{addr}");

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "t",
            "--timeout-ms",
            "1000",
            "watch",
            "--max",
            "1",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 4, "stderr: {}", run.stderr);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("connection_failed"));

    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "watch", "--max", "0"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert!(run.stdout.is_empty());
}
