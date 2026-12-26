mod common;

use common::*;
use serde_json::json;

#[tokio::test(flavor = "multi_thread")]
async fn invoke_success_compact_pretty_stdin_and_file() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
            "--args",
            r#"{"x":1,"y":"z"}"#,
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert!(run.stderr.is_empty());
    assert_eq!(run.stdout.trim(), r#"{"x":1,"y":"z"}"#);
    let request = server.last_request();
    assert_eq!(request.method, "POST");
    assert_eq!(request.path, "/invoke");
    assert_eq!(request.authorization.as_deref(), Some("Bearer secret"));
    assert_eq!(request.name.as_deref(), Some("echo"));
    assert_eq!(request.args, Some(json!({"x": 1, "y": "z"})));

    // Global flags are accepted after the subcommand; --pretty prints indented JSON.
    let run = run_cli(
        temp.path(),
        &[
            "invoke",
            "echo",
            "--args",
            r#"{"a":1}"#,
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "--pretty",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert!(
        run.stdout.contains("\n  \"a\": 1\n"),
        "stdout: {}",
        run.stdout
    );
    assert_eq!(run.stdout_json(), json!({"a": 1}));

    // `--args -` reads stdin.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
            "--args",
            "-",
        ],
        &[],
        Some(r#"{"from":"stdin"}"#),
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(run.stdout_json(), json!({"from": "stdin"}));

    // `--args @file` reads a file.
    let args_file = temp.path().join("args.json");
    std::fs::write(&args_file, r#"{"from":"file"}"#).unwrap();
    let spec = format!("@{}", args_file.display());
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
            "--args",
            &spec,
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(run.stdout_json(), json!({"from": "file"}));

    // Missing --args defaults to {}.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(run.stdout_json(), json!({}));
    assert_eq!(server.last_request().args, Some(json!({})));
}

#[tokio::test(flavor = "multi_thread")]
async fn public_server_receives_no_authorization_header() {
    let server = start_http_server(HttpServerConfig::public()).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();
    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "invoke", "echo", "--args", "{}"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(server.last_request().authorization, None);
}

#[tokio::test(flavor = "multi_thread")]
async fn auth_failures_exit_3() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "wrong",
            "invoke",
            "get_app_version",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 3);
    assert!(run.stdout.is_empty());
    assert_eq!(
        run.stderr_json(),
        json!({"ok": false, "error": {"code": "unauthorized", "message": "unauthorized"}})
    );

    let mut config = HttpServerConfig::with_token("secret");
    config.auth_status = 403;
    let forbidden = start_http_server(config).await;
    let forbidden_endpoint = forbidden.endpoint.clone();
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &forbidden_endpoint,
            "--token",
            "wrong",
            "invoke",
            "get_app_version",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 3);
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("forbidden"));
    assert_eq!(error["error"]["message"], json!("forbidden"));
}

#[tokio::test(flavor = "multi_thread")]
async fn server_and_local_errors_map_to_exit_codes() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();

    // 404 -> exit 2.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "unsupported",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 2);
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("not_found"));
    assert_eq!(error["error"]["message"], json!("unsupported command"));

    // 422 -> exit 1.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "fail_422",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 1);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("unprocessable_entity"));
    assert_eq!(error["error"]["message"], json!("boom"));

    // Structured error body carries code/message.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "fail_structured",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 1);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("custom_code"));
    assert_eq!(error["error"]["message"], json!("custom message"));

    // Plain-text error body.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "fail_text",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 1);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("server_error"));
    assert_eq!(error["error"]["message"], json!("internal exploded"));

    // Non-object --args is rejected locally (exit 2) without contacting the server.
    let before = server.requests().len();
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
            "--args",
            "[1,2]",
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
        .contains("must be a JSON object"));
    assert_eq!(server.requests().len(), before);

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "invoke",
            "echo",
            "--args",
            "{bad",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 2);
    assert_eq!(run.stderr_json()["error"]["code"], json!("usage_error"));

    // Local pagination validation.
    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "requests",
            "list",
            "--limit",
            "-1",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 2);
    let error = run.stderr_json();
    assert_eq!(error["ok"], json!(false));
    assert_eq!(error["error"]["code"], json!("usage_error"));
    assert!(!error["error"]["message"].as_str().unwrap().is_empty());
}
