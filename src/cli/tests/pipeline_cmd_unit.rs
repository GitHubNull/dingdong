use std::io::Cursor;

use clap::Parser;
use dingdong_cli::args::{Cli, Command};
use dingdong_cli::error::CliError;
use dingdong_cli::pipeline_cmd::build_pipeline_call;
use serde_json::{json, Value};

fn parse_cli(args: &[&str]) -> Cli {
    let mut full = vec!["dingdong-cli", "pipeline"];
    full.extend_from_slice(args);
    Cli::try_parse_from(full).expect("parse pipeline command")
}

fn build(args: &[&str], stdin_text: &str) -> Result<(&'static str, Value), CliError> {
    let cli = parse_cli(args);
    let Command::Pipeline(pipeline) = cli.command else {
        panic!("expected pipeline command");
    };
    let mut stdin = Cursor::new(stdin_text.as_bytes().to_vec());
    build_pipeline_call(&pipeline.command, &mut stdin)
}

#[test]
fn validate_builds_config_and_supports_passthrough() {
    let (name, args) = build(&["validate", "--config", r#"{"graphs":[]}"#], "").unwrap();
    assert_eq!(name, "pipeline_validate");
    assert_eq!(args, json!({"config": {"graphs": []}}));

    let (name, args) = build(&["validate", "--args", r#"{"anything":1}"#], "").unwrap();
    assert_eq!(name, "pipeline_validate");
    assert_eq!(args, json!({"anything": 1}));

    let conflict = build(&["validate", "--args", "{}", "--config", "{}"], "").unwrap_err();
    assert_eq!(conflict.exit_code(), 2);

    let missing = build(&["validate"], "").unwrap_err();
    assert_eq!(missing.exit_code(), 2);
}

#[test]
fn test_builds_camel_case_input() {
    let (name, args) = build(
        &[
            "test",
            "--graph",
            r#"{"id":"g1"}"#,
            "--method",
            "POST",
            "--url",
            "https://example.com/api",
            "--body-base64",
            "aGk=",
            "--status-code",
            "201",
            "--headers",
            r#"{"X-Test":"1"}"#,
            "--scripts",
            r#"[{"id":"s1"}]"#,
        ],
        "",
    )
    .unwrap();
    assert_eq!(name, "pipeline_test_run");
    assert_eq!(
        args,
        json!({"input": {
            "graph": {"id": "g1"},
            "scripts": [{"id": "s1"}],
            "direction": "request",
            "method": "POST",
            "url": "https://example.com/api",
            "statusCode": 201,
            "headers": {"X-Test": "1"},
            "bodyBase64": "aGk="
        }})
    );

    let (name, args) = build(
        &[
            "test",
            "--graph",
            r#"{"id":"g1"}"#,
            "--direction",
            "response",
            "--method",
            "GET",
            "--url",
            "http://example.com",
        ],
        "",
    )
    .unwrap();
    assert_eq!(name, "pipeline_test_run");
    assert_eq!(args["input"]["direction"], json!("response"));
    assert_eq!(args["input"]["bodyBase64"], json!(""));

    let bad_scripts = build(
        &[
            "test",
            "--graph",
            "{}",
            "--method",
            "GET",
            "--url",
            "http://example.com",
            "--scripts",
            "{}",
        ],
        "",
    )
    .unwrap_err();
    assert!(bad_scripts.message.contains("JSON array"));
}

#[test]
fn run_builds_inject_input() {
    let (name, args) = build(&["run", "--graph", r#"{"id":"g1"}"#, "--node-id", "n1"], "").unwrap();
    assert_eq!(name, "pipeline_inject_run");
    assert_eq!(
        args,
        json!({"input": {"graph": {"id": "g1"}, "nodeId": "n1"}})
    );

    let missing = build(&["run", "--graph", "{}"], "").unwrap_err();
    assert!(missing.message.contains("--node-id"));
}

#[test]
fn trace_export_import_and_manual_mappings() {
    let (name, args) = build(&["trace", "--enabled", "true"], "").unwrap();
    assert_eq!(name, "pipeline_set_trace");
    assert_eq!(args, json!({"enabled": true}));
    assert_eq!(
        build(&["trace", "--enabled", "false"], "").unwrap().1,
        json!({"enabled": false})
    );

    let (name, args) = build(
        &[
            "export",
            "--config",
            r#"{"graphs":[]}"#,
            "--kind",
            "graph",
            "--graph-id",
            "g1",
        ],
        "",
    )
    .unwrap();
    assert_eq!(name, "pipeline_export_yaml");
    assert_eq!(
        args,
        json!({"config": {"graphs": []}, "kind": "graph", "graphId": "g1"})
    );
    assert_eq!(
        build(&["export", "--config", "{}", "--kind", "bogus"], "")
            .unwrap_err()
            .exit_code(),
        2
    );

    let (name, args) = build(
        &[
            "import",
            "--yaml",
            "version: 1",
            "--current",
            r#"{"graphs":[]}"#,
            "--mode",
            "replace",
        ],
        "",
    )
    .unwrap();
    assert_eq!(name, "pipeline_import_yaml");
    assert_eq!(
        args,
        json!({"yaml": "version: 1", "current": {"graphs": []}, "mode": "replace"})
    );
    let (_, args) = build(
        &["import", "--yaml", "-", "--current", "{}"],
        "graphs: []\n",
    )
    .unwrap();
    assert_eq!(args["yaml"], json!("graphs: []\n"));
    assert!(args.get("mode").is_none());

    let (name, args) = build(
        &[
            "manual",
            "--request-id",
            "42",
            "--side",
            "request",
            "--graph-id",
            "g1",
        ],
        "",
    )
    .unwrap();
    assert_eq!(name, "pipeline_manual_run");
    assert_eq!(
        args,
        json!({"input": {"requestId": 42, "side": "request", "graphId": "g1"}})
    );
    assert_eq!(
        build(
            &[
                "manual",
                "--request-id",
                "0",
                "--side",
                "request",
                "--graph-id",
                "g1"
            ],
            ""
        )
        .unwrap_err()
        .exit_code(),
        2
    );
}

#[test]
fn compile_script_and_go_available() {
    let (name, args) = build(&["compile-script", "--script", r#"{"id":"s"}"#], "").unwrap();
    assert_eq!(name, "pipeline_compile_script");
    assert_eq!(args, json!({"script": {"id": "s"}}));

    let (name, args) = build(&["go-available"], "").unwrap();
    assert_eq!(name, "pipeline_go_available");
    assert_eq!(args, json!({}));
}
