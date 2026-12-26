//! Typed subcommand handlers (requests/proxy/intercept/replay/site/scope).

use std::io::{Read, Write};

use serde_json::{json, Map, Value};

use crate::args::*;
use crate::client::Client;
use crate::commands::call_json;
use crate::error::CliError;
use crate::input::{load_json, load_json_object_required, parse_id_list};

fn validate_pagination(limit: i64, offset: i64) -> Result<(), CliError> {
    if limit < 0 {
        return Err(CliError::usage("--limit must be non-negative"));
    }
    if offset < 0 {
        return Err(CliError::usage("--offset must be non-negative"));
    }
    Ok(())
}

pub(super) async fn cmd_requests(
    client: &Client,
    args: &RequestsArgs,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        RequestsCommand::List { limit, offset } => {
            validate_pagination(*limit, *offset)?;
            call_json(
                client,
                "get_requests",
                json!({ "limit": limit, "offset": offset }),
                stdout,
                pretty,
            )
            .await
        }
        RequestsCommand::Get { id } => {
            call_json(client, "get_request", json!({ "id": id }), stdout, pretty).await
        }
        RequestsCommand::Stats => {
            call_json(client, "get_statistics", json!({}), stdout, pretty).await
        }
        RequestsCommand::Clear => {
            call_json(client, "clear_requests", json!({}), stdout, pretty).await
        }
        RequestsCommand::Delete { ids } => {
            let ids = parse_id_list(ids, "--ids")?;
            call_json(
                client,
                "delete_requests",
                json!({ "ids": ids }),
                stdout,
                pretty,
            )
            .await
        }
        RequestsCommand::Filter {
            operation_id,
            ids,
            config,
        } => {
            let ids = parse_id_list(ids, "--ids")?;
            let config_value = load_json_object_required(config, stdin, "--config")?;
            call_json(
                client,
                "filter_requests",
                json!({
                    "operation_id": operation_id,
                    "ids": ids,
                    "config": config_value,
                }),
                stdout,
                pretty,
            )
            .await
        }
    }
}

pub(super) async fn cmd_proxy(
    client: &Client,
    args: &ProxyArgs,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        ProxyCommand::Status => {
            call_json(client, "get_proxy_status", json!({}), stdout, pretty).await
        }
        ProxyCommand::Start { port } => {
            let invoke_args = match port {
                Some(port) => json!({ "port": port }),
                None => json!({}),
            };
            call_json(client, "start_proxy", invoke_args, stdout, pretty).await
        }
        ProxyCommand::Stop => call_json(client, "stop_proxy", json!({}), stdout, pretty).await,
        ProxyCommand::Restart { port } => {
            let invoke_args = match port {
                Some(port) => json!({ "port": port }),
                None => json!({}),
            };
            call_json(client, "restart_proxy", invoke_args, stdout, pretty).await
        }
        ProxyCommand::Config => {
            call_json(client, "get_proxy_config", json!({}), stdout, pretty).await
        }
    }
}

pub(super) async fn cmd_intercept(
    client: &Client,
    args: &InterceptArgs,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        InterceptCommand::Status => {
            call_json(client, "get_intercept_status", json!({}), stdout, pretty).await
        }
        InterceptCommand::Enable => {
            call_json(client, "enable_intercept", json!({}), stdout, pretty).await
        }
        InterceptCommand::Disable => {
            call_json(client, "disable_intercept", json!({}), stdout, pretty).await
        }
        InterceptCommand::Queue => {
            call_json(client, "get_intercept_queue", json!({}), stdout, pretty).await
        }
        InterceptCommand::Forward {
            request_id,
            body_decoded,
        } => {
            let mut object = Map::new();
            object.insert("request_id".to_string(), json!(request_id));
            if let Some(decoded) = body_decoded {
                object.insert("bodyDecoded".to_string(), json!(decoded));
            }
            call_json(
                client,
                "forward_intercepted_request",
                Value::Object(object),
                stdout,
                pretty,
            )
            .await
        }
        InterceptCommand::Drop { request_id } => {
            call_json(
                client,
                "drop_intercepted_request",
                json!({ "request_id": request_id }),
                stdout,
                pretty,
            )
            .await
        }
        InterceptCommand::Modify {
            request_id,
            modifications,
        } => {
            let modifications = load_json(modifications, stdin, "--modifications")?;
            call_json(
                client,
                "modify_intercepted_request",
                json!({ "request_id": request_id, "modifications": modifications }),
                stdout,
                pretty,
            )
            .await
        }
        InterceptCommand::Config => {
            call_json(client, "get_intercept_config", json!({}), stdout, pretty).await
        }
    }
}

pub(super) async fn cmd_replay(
    client: &Client,
    args: &ReplayArgs,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        ReplayCommand::Request { data } => {
            let request_data = load_json_object_required(data, stdin, "--data")?;
            call_json(
                client,
                "replay_request",
                json!({ "request_data": request_data }),
                stdout,
                pretty,
            )
            .await
        }
        ReplayCommand::History { limit, offset } => {
            validate_pagination(*limit, *offset)?;
            call_json(
                client,
                "get_replay_history",
                json!({ "limit": limit, "offset": offset }),
                stdout,
                pretty,
            )
            .await
        }
    }
}

pub(super) async fn cmd_site(
    client: &Client,
    args: &SiteArgs,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        SiteCommand::Map => call_json(client, "list_site_map", json!({}), stdout, pretty).await,
        SiteCommand::Requests {
            host,
            path_prefix,
            limit,
        } => {
            validate_pagination(*limit, 0)?;
            let mut object = Map::new();
            object.insert("host".to_string(), json!(host));
            if let Some(prefix) = path_prefix {
                object.insert("path_prefix".to_string(), json!(prefix));
            }
            object.insert("limit".to_string(), json!(limit));
            call_json(
                client,
                "list_site_map_requests",
                Value::Object(object),
                stdout,
                pretty,
            )
            .await
        }
    }
}

pub(super) async fn cmd_scope(
    client: &Client,
    args: &ScopeArgs,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    match &args.command {
        ScopeCommand::Get => call_json(client, "get_scope", json!({}), stdout, pretty).await,
        ScopeCommand::Save { config } => {
            let config_value = load_json_object_required(config, stdin, "--config")?;
            call_json(
                client,
                "save_scope",
                json!({ "config": config_value }),
                stdout,
                pretty,
            )
            .await
        }
    }
}
