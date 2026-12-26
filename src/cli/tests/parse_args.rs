use clap::Parser;
use dingdong_cli::args::*;

fn parse(args: &[&str]) -> Cli {
    let mut full = vec!["dingdong-cli"];
    full.extend_from_slice(args);
    Cli::try_parse_from(full).expect("parse cli")
}

#[test]
fn global_defaults_and_position() {
    let cli = parse(&["doctor"]);
    assert!(matches!(cli.command, Command::Doctor));
    assert_eq!(cli.endpoint, None);
    assert_eq!(cli.token, None);
    assert_eq!(cli.token_file, None);
    assert_eq!(cli.bootstrap, None);
    assert!(!cli.pretty);
    assert_eq!(cli.timeout_ms, 15_000);

    let cli = parse(&[
        "-e",
        "http://127.0.0.1:1999",
        "--token",
        "tok",
        "--token-file",
        "/tmp/tok",
        "--bootstrap",
        "/tmp/boot.json",
        "--pretty",
        "--timeout-ms",
        "2500",
        "info",
    ]);
    assert_eq!(cli.endpoint.as_deref(), Some("http://127.0.0.1:1999"));
    assert_eq!(cli.token.as_deref(), Some("tok"));
    assert_eq!(
        cli.token_file.as_deref(),
        Some(std::path::Path::new("/tmp/tok"))
    );
    assert_eq!(
        cli.bootstrap.as_deref(),
        Some(std::path::Path::new("/tmp/boot.json"))
    );
    assert!(cli.pretty);
    assert_eq!(cli.timeout_ms, 2500);
    assert!(matches!(cli.command, Command::Info));

    // Global options are also accepted after the subcommand.
    let cli = parse(&[
        "invoke",
        "echo",
        "--args",
        "{}",
        "--endpoint",
        "http://127.0.0.1:2000",
        "--token",
        "later",
        "--pretty",
    ]);
    assert_eq!(cli.endpoint.as_deref(), Some("http://127.0.0.1:2000"));
    assert_eq!(cli.token.as_deref(), Some("later"));
    assert!(cli.pretty);
    match cli.command {
        Command::Invoke(args) => {
            assert_eq!(args.command, "echo");
            assert_eq!(args.args.as_deref(), Some("{}"));
        }
        other => panic!("unexpected command: {other:?}"),
    }
}

#[test]
fn invoke_and_commands_schema_parse() {
    match parse(&["invoke", "get_project_info"]).command {
        Command::Invoke(args) => assert_eq!(args.args, None),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["invoke", "echo", "--args", "@file.json"]).command {
        Command::Invoke(args) => assert_eq!(args.args.as_deref(), Some("@file.json")),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["commands", "--category", "pipeline"]).command {
        Command::Commands(args) => assert_eq!(args.category.as_deref(), Some("pipeline")),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["schema"]).command {
        Command::Schema(args) => assert_eq!(args.command, None),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["schema", "get_requests"]).command {
        Command::Schema(args) => assert_eq!(args.command.as_deref(), Some("get_requests")),
        other => panic!("unexpected: {other:?}"),
    }
}

#[test]
fn requests_commands_parse() {
    match parse(&["requests", "list"]).command {
        Command::Requests(args) => match args.command {
            RequestsCommand::List { limit, offset } => {
                assert_eq!(limit, 50);
                assert_eq!(offset, 0);
            }
            other => panic!("unexpected: {other:?}"),
        },
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["requests", "list", "--limit", "10", "--offset", "5"]).command {
        Command::Requests(args) => match args.command {
            RequestsCommand::List { limit, offset } => {
                assert_eq!(limit, 10);
                assert_eq!(offset, 5);
            }
            other => panic!("unexpected: {other:?}"),
        },
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["requests", "get", "--id", "42"]).command {
        Command::Requests(args) => match args.command {
            RequestsCommand::Get { id } => assert_eq!(id, 42),
            other => panic!("unexpected: {other:?}"),
        },
        other => panic!("unexpected: {other:?}"),
    }
    assert!(matches!(
        parse(&["requests", "stats"]).command,
        Command::Requests(RequestsArgs {
            command: RequestsCommand::Stats
        })
    ));
    assert!(matches!(
        parse(&["requests", "clear"]).command,
        Command::Requests(RequestsArgs {
            command: RequestsCommand::Clear
        })
    ));
    match parse(&["requests", "delete", "--ids", "1,2,3"]).command {
        Command::Requests(args) => match args.command {
            RequestsCommand::Delete { ids } => assert_eq!(ids, "1,2,3"),
            other => panic!("unexpected: {other:?}"),
        },
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "requests",
        "filter",
        "--operation-id",
        "op1",
        "--ids",
        "1,2",
        "--config",
        "{}",
    ])
    .command
    {
        Command::Requests(args) => match args.command {
            RequestsCommand::Filter {
                operation_id,
                ids,
                config,
            } => {
                assert_eq!(operation_id, "op1");
                assert_eq!(ids, "1,2");
                assert_eq!(config, "{}");
            }
            other => panic!("unexpected: {other:?}"),
        },
        other => panic!("unexpected: {other:?}"),
    }
}

#[test]
fn proxy_intercept_replay_site_scope_parse() {
    assert!(matches!(
        parse(&["proxy", "status"]).command,
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Status
        })
    ));
    match parse(&["proxy", "start"]).command {
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Start { port },
        }) => assert_eq!(port, None),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["proxy", "start", "--port", "8888"]).command {
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Start { port },
        }) => assert_eq!(port, Some(8888)),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["proxy", "restart", "--port", "8899"]).command {
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Restart { port },
        }) => assert_eq!(port, Some(8899)),
        other => panic!("unexpected: {other:?}"),
    }
    assert!(matches!(
        parse(&["proxy", "stop"]).command,
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Stop
        })
    ));
    assert!(matches!(
        parse(&["proxy", "config"]).command,
        Command::Proxy(ProxyArgs {
            command: ProxyCommand::Config
        })
    ));

    assert!(matches!(
        parse(&["intercept", "status"]).command,
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Status
        })
    ));
    assert!(matches!(
        parse(&["intercept", "enable"]).command,
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Enable
        })
    ));
    assert!(matches!(
        parse(&["intercept", "disable"]).command,
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Disable
        })
    ));
    assert!(matches!(
        parse(&["intercept", "queue"]).command,
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Queue
        })
    ));
    assert!(matches!(
        parse(&["intercept", "config"]).command,
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Config
        })
    ));

    match parse(&["intercept", "forward", "--request-id", "abc"]).command {
        Command::Intercept(InterceptArgs {
            command:
                InterceptCommand::Forward {
                    request_id,
                    body_decoded,
                },
        }) => {
            assert_eq!(request_id, "abc");
            assert_eq!(body_decoded, None);
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "intercept",
        "forward",
        "--request-id",
        "abc",
        "--body-decoded",
    ])
    .command
    {
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Forward { body_decoded, .. },
        }) => assert_eq!(body_decoded, Some(true)),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "intercept",
        "forward",
        "--request-id",
        "abc",
        "--body-decoded",
        "false",
    ])
    .command
    {
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Forward { body_decoded, .. },
        }) => assert_eq!(body_decoded, Some(false)),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["intercept", "drop", "--request-id", "id-1"]).command {
        Command::Intercept(InterceptArgs {
            command: InterceptCommand::Drop { request_id },
        }) => assert_eq!(request_id, "id-1"),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "intercept",
        "modify",
        "--request-id",
        "id-2",
        "--modifications",
        "{}",
    ])
    .command
    {
        Command::Intercept(InterceptArgs {
            command:
                InterceptCommand::Modify {
                    request_id,
                    modifications,
                },
        }) => {
            assert_eq!(request_id, "id-2");
            assert_eq!(modifications, "{}");
        }
        other => panic!("unexpected: {other:?}"),
    }

    match parse(&["replay", "request", "--data", "{}"]).command {
        Command::Replay(ReplayArgs {
            command: ReplayCommand::Request { data },
        }) => assert_eq!(data, "{}"),
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&["replay", "history"]).command {
        Command::Replay(ReplayArgs {
            command: ReplayCommand::History { limit, offset },
        }) => {
            assert_eq!(limit, 50);
            assert_eq!(offset, 0);
        }
        other => panic!("unexpected: {other:?}"),
    }

    assert!(matches!(
        parse(&["site", "map"]).command,
        Command::Site(SiteArgs {
            command: SiteCommand::Map
        })
    ));
    match parse(&["site", "requests", "--host", "example.com"]).command {
        Command::Site(SiteArgs {
            command:
                SiteCommand::Requests {
                    host,
                    path_prefix,
                    limit,
                },
        }) => {
            assert_eq!(host, "example.com");
            assert_eq!(path_prefix, None);
            assert_eq!(limit, 100);
        }
        other => panic!("unexpected: {other:?}"),
    }
    match parse(&[
        "site",
        "requests",
        "--host",
        "example.com",
        "--path-prefix",
        "/api",
        "--limit",
        "20",
    ])
    .command
    {
        Command::Site(SiteArgs {
            command: SiteCommand::Requests {
                path_prefix, limit, ..
            },
        }) => {
            assert_eq!(path_prefix.as_deref(), Some("/api"));
            assert_eq!(limit, 20);
        }
        other => panic!("unexpected: {other:?}"),
    }

    assert!(matches!(
        parse(&["scope", "get"]).command,
        Command::Scope(ScopeArgs {
            command: ScopeCommand::Get
        })
    ));
    match parse(&["scope", "save", "--config", "{}"]).command {
        Command::Scope(ScopeArgs {
            command: ScopeCommand::Save { config },
        }) => assert_eq!(config, "{}"),
        other => panic!("unexpected: {other:?}"),
    }
}
