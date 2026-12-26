mod common;

use std::path::Path;

use common::*;
use serde_json::{json, Value};

async fn invoke_and_record(
    server: &HttpTestServer,
    endpoint: &str,
    cwd: &Path,
    cli_args: &[&str],
    expected_name: &str,
    expected_args: Value,
) {
    let mut args: Vec<&str> = vec!["--endpoint", endpoint, "--token", "secret"];
    args.extend_from_slice(cli_args);
    let run = run_cli(cwd, &args, &[], None).await;
    assert_eq!(
        run.status, 0,
        "cli args {cli_args:?} failed with stderr: {}",
        run.stderr
    );
    let request = server.last_request();
    assert_eq!(
        request.name.as_deref(),
        Some(expected_name),
        "cli args {cli_args:?}"
    );
    assert_eq!(request.args, Some(expected_args), "cli args {cli_args:?}");
    assert_eq!(
        request.authorization.as_deref(),
        Some("Bearer secret"),
        "cli args {cli_args:?}"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn typed_subcommands_map_expected_invoke_args() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();
    let cwd = temp.path();

    let cases: Vec<(Vec<&str>, &str, Value)> = vec![
        (
            vec!["requests", "list", "--limit", "10", "--offset", "5"],
            "get_requests",
            json!({"limit": 10, "offset": 5}),
        ),
        (
            vec!["requests", "get", "--id", "7"],
            "get_request",
            json!({"id": 7}),
        ),
        (vec!["requests", "stats"], "get_statistics", json!({})),
        (vec!["requests", "clear"], "clear_requests", json!({})),
        (
            vec!["requests", "delete", "--ids", "1, 2,3"],
            "delete_requests",
            json!({"ids": [1, 2, 3]}),
        ),
        (
            vec![
                "requests",
                "filter",
                "--operation-id",
                "op1",
                "--ids",
                "7",
                "--config",
                r#"{"inScopeOnly":true}"#,
            ],
            "filter_requests",
            json!({
                "operation_id": "op1",
                "ids": [7],
                "config": {"inScopeOnly": true}
            }),
        ),
        (vec!["proxy", "status"], "get_proxy_status", json!({})),
        (vec!["proxy", "start"], "start_proxy", json!({})),
        (
            vec!["proxy", "start", "--port", "8888"],
            "start_proxy",
            json!({"port": 8888}),
        ),
        (vec!["proxy", "stop"], "stop_proxy", json!({})),
        (
            vec!["proxy", "restart", "--port", "8899"],
            "restart_proxy",
            json!({"port": 8899}),
        ),
        (vec!["proxy", "config"], "get_proxy_config", json!({})),
        (
            vec!["intercept", "status"],
            "get_intercept_status",
            json!({}),
        ),
        (vec!["intercept", "enable"], "enable_intercept", json!({})),
        (vec!["intercept", "disable"], "disable_intercept", json!({})),
        (vec!["intercept", "queue"], "get_intercept_queue", json!({})),
        (
            vec!["intercept", "forward", "--request-id", "id-1"],
            "forward_intercepted_request",
            json!({"request_id": "id-1"}),
        ),
        (
            vec![
                "intercept",
                "forward",
                "--request-id",
                "id-1",
                "--body-decoded",
            ],
            "forward_intercepted_request",
            json!({"request_id": "id-1", "bodyDecoded": true}),
        ),
        (
            vec![
                "intercept",
                "forward",
                "--request-id",
                "id-1",
                "--body-decoded",
                "false",
            ],
            "forward_intercepted_request",
            json!({"request_id": "id-1", "bodyDecoded": false}),
        ),
        (
            vec!["intercept", "drop", "--request-id", "id-2"],
            "drop_intercepted_request",
            json!({"request_id": "id-2"}),
        ),
        (
            vec![
                "intercept",
                "modify",
                "--request-id",
                "id-3",
                "--modifications",
                r#"{"headers":{}}"#,
            ],
            "modify_intercepted_request",
            json!({"request_id": "id-3", "modifications": {"headers": {}}}),
        ),
        (
            vec!["intercept", "config"],
            "get_intercept_config",
            json!({}),
        ),
        (
            vec!["replay", "request", "--data", r#"{"method":"GET"}"#],
            "replay_request",
            json!({"request_data": {"method": "GET"}}),
        ),
        (
            vec!["replay", "history"],
            "get_replay_history",
            json!({"limit": 50, "offset": 0}),
        ),
        (
            vec!["replay", "history", "--limit", "5", "--offset", "2"],
            "get_replay_history",
            json!({"limit": 5, "offset": 2}),
        ),
        (vec!["site", "map"], "list_site_map", json!({})),
        (
            vec!["site", "requests", "--host", "example.com"],
            "list_site_map_requests",
            json!({"host": "example.com", "limit": 100}),
        ),
        (
            vec![
                "site",
                "requests",
                "--host",
                "example.com",
                "--path-prefix",
                "/api",
                "--limit",
                "5",
            ],
            "list_site_map_requests",
            json!({"host": "example.com", "path_prefix": "/api", "limit": 5}),
        ),
        (vec!["scope", "get"], "get_scope", json!({})),
        (
            vec!["scope", "save", "--config", r#"{"version":"1.0"}"#],
            "save_scope",
            json!({"config": {"version": "1.0"}}),
        ),
    ];

    for (cli_args, expected_name, expected_args) in cases {
        invoke_and_record(
            &server,
            &endpoint,
            cwd,
            &cli_args,
            expected_name,
            expected_args,
        )
        .await;
    }
}
