use clap::error::ErrorKind as ClapErrorKind;
use clap::Parser;
use dingdong_cli::args::*;

fn parse(args: &[&str]) -> Cli {
    let mut full = vec!["dingdong-cli"];
    full.extend_from_slice(args);
    Cli::try_parse_from(full).expect("parse cli")
}

fn parse_err(args: &[&str]) -> clap::Error {
    let mut full = vec!["dingdong-cli"];
    full.extend_from_slice(args);
    Cli::try_parse_from(full).expect_err("expected parse error")
}

#[test]
fn pipeline_and_watch_parse() {
    match parse(&["pipeline", "validate", "--config", "{}"]).command {
        Command::Pipeline(PipelineArgs {
            command: PipelineCommand::Validate { common, config },
        }) => {
            assert_eq!(common.args, None);
            assert_eq!(config.as_deref(), Some("{}"));
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "pipeline",
        "test",
        "--graph",
        "{}",
        "--method",
        "GET",
        "--url",
        "http://example.com",
        "--direction",
        "response",
        "--body-base64",
        "aGk=",
        "--status-code",
        "200",
        "--headers",
        "{}",
        "--scripts",
        "[]",
    ])
    .command
    {
        Command::Pipeline(PipelineArgs {
            command:
                PipelineCommand::Test {
                    direction,
                    status_code,
                    body_base64,
                    ..
                },
        }) => {
            assert_eq!(direction, Some(DirectionArg::Response));
            assert_eq!(status_code, Some(200));
            assert_eq!(body_base64.as_deref(), Some("aGk="));
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["pipeline", "trace", "--enabled", "true"]).command {
        Command::Pipeline(PipelineArgs {
            command: PipelineCommand::Trace { enabled, .. },
        }) => assert_eq!(enabled, Some(true)),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "pipeline",
        "manual",
        "--request-id",
        "42",
        "--side",
        "request",
        "--graph-id",
        "g",
    ])
    .command
    {
        Command::Pipeline(PipelineArgs {
            command:
                PipelineCommand::Manual {
                    request_id,
                    side,
                    graph_id,
                    ..
                },
        }) => {
            assert_eq!(request_id, Some(42));
            assert_eq!(side, Some(DirectionArg::Request));
            assert_eq!(graph_id.as_deref(), Some("g"));
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["pipeline", "validate", "--args", "{}"]).command {
        Command::Pipeline(PipelineArgs {
            command: PipelineCommand::Validate { common, config },
        }) => {
            assert_eq!(common.args.as_deref(), Some("{}"));
            assert_eq!(config, None);
        }
        other => panic!("unexpected: {other:?}"),
    }

    match parse(&["watch", "--event", "a,b", "--max", "2"]).command {
        Command::Watch(args) => {
            assert_eq!(args.event, vec!["a".to_string(), "b".to_string()]);
            assert_eq!(args.max, Some(2));
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["watch"]).command {
        Command::Watch(args) => {
            assert!(args.event.is_empty());
            assert_eq!(args.max, None);
        }
        other => panic!("unexpected: {other:?}"),
    }
}

#[test]
fn clap_errors_and_help() {
    let error = parse_err(&["nope"]);
    assert_eq!(error.exit_code(), 2);
    assert!(error.use_stderr());
    assert!(
        error.to_string().contains("unrecognized subcommand") || error.to_string().contains("nope")
    );

    let error = parse_err(&["invoke"]);
    assert_eq!(error.exit_code(), 2);

    let error = parse_err(&["site", "requests"]);
    assert_eq!(error.exit_code(), 2);

    let error = parse_err(&["proxy", "start", "--port", "not-a-number"]);
    assert_eq!(error.exit_code(), 2);

    let error = parse_err(&["--timeout-ms", "abc", "doctor"]);
    assert_eq!(error.exit_code(), 2);

    let error = parse_err(&["pipeline", "manual", "--side", "sideways"]);
    assert_eq!(error.exit_code(), 2);

    let help = parse_err(&["--help"]);
    assert_eq!(help.kind(), ClapErrorKind::DisplayHelp);
    assert_eq!(help.exit_code(), 0);
    let text = help.to_string();
    assert!(text.contains("Examples:"));
    assert!(text.contains("Remote endpoints:"));
    assert!(text.contains("dingdong-cli doctor"));

    let sub_help = parse_err(&["pipeline", "manual", "--help"]);
    assert_eq!(sub_help.kind(), ClapErrorKind::DisplayHelp);
    let text = sub_help.to_string();
    assert!(text.contains("pipeline_manual_run"));

    let version = parse_err(&["--version"]);
    assert_eq!(version.kind(), ClapErrorKind::DisplayVersion);
}
