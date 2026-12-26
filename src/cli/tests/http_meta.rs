mod common;

use common::*;
use serde_json::json;

#[tokio::test(flavor = "multi_thread")]
async fn capabilities_commands_and_schema() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();

    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "--token", "secret", "commands"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    let names: Vec<&str> = output["commands"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| item["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, vec!["alpha", "beta", "gamma", "zeta"]);
    let request = server.last_request();
    assert_eq!(request.method, "GET");
    assert_eq!(request.path, "/capabilities");
    assert_eq!(request.authorization.as_deref(), Some("Bearer secret"));

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "commands",
            "--category",
            "alpha",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    let names: Vec<&str> = output["commands"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| item["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, vec!["alpha", "beta"]);

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "commands",
            "--category",
            "none",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(run.stdout_json(), json!({"commands": []}));

    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "--token", "secret", "schema"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        run.stdout_json(),
        json!({"version": 1, "commands": default_commands()})
    );

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "schema",
            "beta",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        run.stdout_json(),
        json!({"name": "beta", "category": "alpha", "summary": "B", "argsExample": "{}"})
    );

    let run = run_cli(
        temp.path(),
        &[
            "--endpoint",
            &endpoint,
            "--token",
            "secret",
            "schema",
            "missing",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 2);
    let error = run.stderr_json();
    assert_eq!(error["error"]["code"], json!("not_found"));
    assert!(error["error"]["message"]
        .as_str()
        .unwrap()
        .contains("unknown command: missing"));
}

#[tokio::test(flavor = "multi_thread")]
async fn doctor_and_info_collect_fields_in_order() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();

    let base = temp.path().join("data/config/cli.runtime.json");
    assert!(!base.exists());
    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "--token", "secret", "doctor"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["ok"], json!(true));
    assert_eq!(output["endpoint"], json!(endpoint));
    assert_eq!(output["endpointSource"], json!("flag"));
    assert_eq!(output["tokenSource"], json!("flag"));
    assert_eq!(output["runtimeFileExists"], json!(false));
    assert!(output["runtimeFile"]
        .as_str()
        .unwrap()
        .ends_with("cli.runtime.json"));
    assert_eq!(output["connected"], json!(true));
    assert_eq!(output["auth"], json!(true));
    assert_eq!(output["version"], json!("9.9.9"));
    assert_eq!(output["proxy"], json!({"running": true, "port": 1421}));
    let names: Vec<Option<String>> = server
        .requests()
        .into_iter()
        .map(|request| request.name)
        .collect();
    assert_eq!(
        names,
        vec![
            Some("get_app_version".to_string()),
            Some("get_proxy_status".to_string())
        ]
    );

    let run = run_cli(
        temp.path(),
        &["--endpoint", &endpoint, "--token", "secret", "info"],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["ok"], json!(true));
    assert_eq!(output["version"], json!("9.9.9"));
    assert_eq!(output["system"], json!({"platform": "linux"}));
    assert_eq!(output["proxy"], json!({"running": true, "port": 1421}));
    assert_eq!(output["intercept"], json!({"enabled": false}));
    assert_eq!(output["project"], json!({"name": "demo-project"}));
    let names: Vec<Option<String>> = server
        .requests()
        .into_iter()
        .skip(2)
        .map(|request| request.name)
        .collect();
    assert_eq!(
        names,
        vec![
            Some("get_system_info".to_string()),
            Some("get_proxy_status".to_string()),
            Some("get_intercept_status".to_string()),
            Some("get_project_info".to_string()),
            Some("get_app_version".to_string()),
        ]
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn runtime_bootstrap_token_file_and_env_discovery() {
    let server = start_http_server(HttpServerConfig::with_token("runtime-tok")).await;
    let temp = tempfile::tempdir().unwrap();

    let runtime_path = temp.path().join("boot.json");
    std::fs::write(
        &runtime_path,
        json!({
            "version": 1,
            "host": "127.0.0.1",
            "port": server.port(),
            "token": "runtime-tok",
            "pid": 99,
            "startedAt": "2026-12-26T00:00:00Z"
        })
        .to_string(),
    )
    .unwrap();
    let spec = runtime_path.to_string_lossy().to_string();
    let run = run_cli(temp.path(), &["--bootstrap", &spec, "doctor"], &[], None).await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["endpoint"], json!(server.endpoint));
    assert_eq!(output["endpointSource"], json!("runtime"));
    assert_eq!(output["tokenSource"], json!("runtime"));
    assert_eq!(output["runtimeFile"], json!(spec));
    assert_eq!(output["runtimeFileExists"], json!(true));
    assert_eq!(
        server.last_request().authorization.as_deref(),
        Some("Bearer runtime-tok")
    );

    // Legacy runtime file in <data_root>/config/cli.runtime.json.
    let data_runtime = temp.path().join("data/config/cli.runtime.json");
    std::fs::create_dir_all(data_runtime.parent().unwrap()).unwrap();
    std::fs::write(
        &data_runtime,
        json!({"token": "runtime-tok", "port": server.port()}).to_string(),
    )
    .unwrap();
    let run = run_cli(temp.path(), &["doctor"], &[], None).await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["endpoint"], json!(server.endpoint));
    assert_eq!(output["endpointSource"], json!("runtime"));
    assert_eq!(output["tokenSource"], json!("runtime"));

    // Env endpoint/token.
    let temp2 = tempfile::tempdir().unwrap();
    let run = run_cli(
        temp2.path(),
        &["doctor"],
        &[
            ("DINGDONG_CLI_ENDPOINT", &server.endpoint),
            ("DINGDONG_CLI_TOKEN", "runtime-tok"),
        ],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["endpointSource"], json!("env"));
    assert_eq!(output["tokenSource"], json!("env"));
    assert_eq!(output["endpoint"], json!(server.endpoint));

    // --token-file trims whitespace.
    let token_file = temp2.path().join("token.txt");
    std::fs::write(&token_file, "runtime-tok\n").unwrap();
    let token_spec = token_file.to_string_lossy().to_string();
    let run = run_cli(
        temp2.path(),
        &[
            "--endpoint",
            &server.endpoint,
            "--token-file",
            &token_spec,
            "doctor",
        ],
        &[],
        None,
    )
    .await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    let output = run.stdout_json();
    assert_eq!(output["endpointSource"], json!("flag"));
    assert_eq!(output["tokenSource"], json!("token-file"));
}

#[tokio::test(flavor = "multi_thread")]
async fn pipeline_subcommands_map_to_bridge_commands() {
    let server = start_http_server(HttpServerConfig::with_token("secret")).await;
    let temp = tempfile::tempdir().unwrap();
    let endpoint = server.endpoint.clone();
    let base = ["--endpoint", endpoint.as_str(), "--token", "secret"];

    let mut args = base.to_vec();
    args.extend_from_slice(&[
        "pipeline",
        "manual",
        "--request-id",
        "42",
        "--side",
        "response",
        "--graph-id",
        "g1",
    ]);
    let run = run_cli(temp.path(), &args, &[], None).await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        server.last_request().name.as_deref(),
        Some("pipeline_manual_run")
    );
    assert_eq!(
        server.last_request().args,
        Some(json!({"input": {"requestId": 42, "side": "response", "graphId": "g1"}}))
    );

    let mut args = base.to_vec();
    args.extend_from_slice(&[
        "pipeline",
        "validate",
        "--args",
        r#"{"config":{"graphs":[]}}"#,
    ]);
    let run = run_cli(temp.path(), &args, &[], None).await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        server.last_request().name.as_deref(),
        Some("pipeline_validate")
    );
    assert_eq!(
        server.last_request().args,
        Some(json!({"config": {"graphs": []}}))
    );

    let yaml_file = temp.path().join("graph.yaml");
    std::fs::write(&yaml_file, "version: 1\ngraphs: []\n").unwrap();
    let yaml_spec = format!("@{}", yaml_file.display());
    let mut args = base.to_vec();
    args.extend_from_slice(&[
        "pipeline",
        "import",
        "--yaml",
        &yaml_spec,
        "--current",
        "{}",
        "--mode",
        "merge",
    ]);
    let run = run_cli(temp.path(), &args, &[], None).await;
    assert_eq!(run.status, 0, "stderr: {}", run.stderr);
    assert_eq!(
        server.last_request().name.as_deref(),
        Some("pipeline_import_yaml")
    );
    assert_eq!(
        server.last_request().args,
        Some(json!({"yaml": "version: 1\ngraphs: []\n", "current": {}, "mode": "merge"}))
    );

    let before = server.requests().len();
    let mut args = base.to_vec();
    args.extend_from_slice(&["pipeline", "validate", "--args", "{}", "--config", "{}"]);
    let run = run_cli(temp.path(), &args, &[], None).await;
    assert_eq!(run.status, 2);
    assert_eq!(run.stderr_json()["error"]["code"], json!("usage_error"));
    assert_eq!(server.requests().len(), before);
}
