mod common;

use common::*;
use serde_json::json;

#[tokio::test(flavor = "multi_thread")]
async fn connection_failure_and_timeout_exit_4() {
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
            "token",
            "--timeout-ms",
            "1000",
            "invoke",
            "get_app_version",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 4, "stderr: {}", run.stderr);
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("connection_failed"));

    let server = start_http_server(HttpServerConfig::public()).await;
    let endpoint = server.endpoint.clone();
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--timeout-ms",
            "200",
            "invoke",
            "hang",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 4, "stderr: {}", run.stderr);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("timeout"));
}

#[tokio::test(flavor = "multi_thread")]
async fn help_and_usage_errors_exit_codes() {
    let temp = tempfile::tempdir().unwrap();

    let run = run_cli(temp.path(), &["--help"], &[], None).await;
    assert_eq!(run.status, 0);
    assert!(run.stderr.is_empty());
    assert!(run.stdout.contains("dingdong-cli"));
    assert!(run.stdout.contains("doctor"));
    assert!(run.stdout.contains("Remote endpoints:"));
    assert!(run.stdout.contains("Examples:"));

    let run = run_cli(temp.path(), &["pipeline", "manual", "--help"], &[], None).await;
    assert_eq!(run.status, 0);
    assert!(run.stdout.contains("pipeline_manual_run"));

    let run = run_cli(temp.path(), &["nope"], &[], None).await;
    assert_eq!(run.status, 2);
    assert!(run.stdout.is_empty());
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("usage_error"));
    assert!(error["error"]["message"].as_str().unwrap().contains("nope"));

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            "http://127.0.0.1:1421",
            "--timeout-ms",
            "0",
            "doctor",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 2);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("usage_error"));
    assert!(error["error"]["message"]
        .as_str()
        .unwrap()
        .contains("--timeout-ms"));
}
