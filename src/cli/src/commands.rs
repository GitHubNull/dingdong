//! Subcommand execution and mapping to bridge invoke calls.

use std::io::{Read, Write};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};

use crate::args::*;
use crate::client::Client;
use crate::discovery::Discovery;
use crate::error::CliError;
use crate::input::load_json_object;
use crate::output::emit_json;
use crate::pipeline_cmd::build_pipeline_call;
use crate::typed_commands::{
    cmd_intercept, cmd_proxy, cmd_replay, cmd_requests, cmd_scope, cmd_site,
};
use crate::watch::{run_watch, WatchOptions};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DoctorOutput {
    ok: bool,
    endpoint: String,
    endpoint_source: &'static str,
    token_source: &'static str,
    runtime_file: String,
    runtime_file_exists: bool,
    connected: bool,
    auth: bool,
    version: Value,
    proxy: Value,
}

#[derive(Serialize)]
struct InfoOutput {
    ok: bool,
    version: Value,
    system: Value,
    proxy: Value,
    intercept: Value,
    project: Value,
}

#[derive(Serialize)]
struct CommandsOutput {
    commands: Vec<Value>,
}

pub(super) async fn call_json(
    client: &Client,
    name: &str,
    args: Value,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    let result = client.invoke(name, args).await?;
    emit_json(stdout, &result, pretty)
}

fn command_sort_key(item: &Value) -> (String, String) {
    let category = item
        .get("category")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let name = item
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    (category, name)
}

async fn cmd_doctor(
    client: &Client,
    discovery: &Discovery,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    let version = client.invoke("get_app_version", json!({})).await?;
    let proxy = client.invoke("get_proxy_status", json!({})).await?;
    let output = DoctorOutput {
        ok: true,
        endpoint: discovery.endpoint.clone(),
        endpoint_source: discovery.endpoint_source.as_str(),
        token_source: discovery.token_source.as_str(),
        runtime_file: discovery.runtime_file.to_string_lossy().to_string(),
        runtime_file_exists: discovery.runtime_file_exists,
        connected: true,
        auth: true,
        version,
        proxy,
    };
    emit_json(stdout, &output, pretty)
}

async fn cmd_info(client: &Client, stdout: &mut dyn Write, pretty: bool) -> Result<(), CliError> {
    let system = client.invoke("get_system_info", json!({})).await?;
    let proxy = client.invoke("get_proxy_status", json!({})).await?;
    let intercept = client.invoke("get_intercept_status", json!({})).await?;
    let project = client.invoke("get_project_info", json!({})).await?;
    let version = client.invoke("get_app_version", json!({})).await?;
    let output = InfoOutput {
        ok: true,
        version,
        system,
        proxy,
        intercept,
        project,
    };
    emit_json(stdout, &output, pretty)
}

async fn cmd_commands(
    client: &Client,
    args: &CommandsArgs,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    let capabilities = client.capabilities().await?;
    let mut commands: Vec<Value> = capabilities
        .get("commands")
        .and_then(Value::as_array)
        .cloned()
        .ok_or_else(|| {
            CliError::server(
                "invalid_response",
                "invalid capabilities response: missing commands array",
            )
        })?;
    if let Some(category) = &args.category {
        commands
            .retain(|item| item.get("category").and_then(Value::as_str) == Some(category.as_str()));
    }
    commands.sort_by_key(command_sort_key);
    emit_json(stdout, &CommandsOutput { commands }, pretty)
}

async fn cmd_schema(
    client: &Client,
    args: &SchemaArgs,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    let capabilities = client.capabilities().await?;
    let Some(command_name) = &args.command else {
        return emit_json(stdout, &capabilities, pretty);
    };
    let commands = capabilities
        .get("commands")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            CliError::server(
                "invalid_response",
                "invalid capabilities response: missing commands array",
            )
        })?;
    match commands
        .iter()
        .find(|item| item.get("name").and_then(Value::as_str) == Some(command_name.as_str()))
    {
        Some(item) => emit_json(stdout, item, pretty),
        None => Err(CliError::not_found(
            "not_found",
            format!("unknown command: {command_name}"),
        )),
    }
}

async fn cmd_pipeline(
    client: &Client,
    args: &PipelineArgs,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
    pretty: bool,
) -> Result<(), CliError> {
    let (name, invoke_args) = build_pipeline_call(&args.command, stdin)?;
    call_json(client, name, invoke_args, stdout, pretty).await
}

/// Execute the parsed CLI command.
pub async fn execute(
    cli: &Cli,
    discovery: &Discovery,
    stdin: &mut dyn Read,
    stdout: &mut dyn Write,
) -> Result<(), CliError> {
    let pretty = cli.pretty;
    if let Command::Watch(args) = &cli.command {
        let options = WatchOptions {
            endpoint: discovery.endpoint.clone(),
            token: discovery.token.clone(),
            filter: args.event.clone(),
            max: args.max,
            timeout: Duration::from_millis(cli.timeout_ms),
        };
        return run_watch(options, stdout).await;
    }

    let client = Client::new(
        &discovery.endpoint,
        discovery.token.clone(),
        Duration::from_millis(cli.timeout_ms),
    )?;

    match &cli.command {
        Command::Doctor => cmd_doctor(&client, discovery, stdout, pretty).await,
        Command::Info => cmd_info(&client, stdout, pretty).await,
        Command::Invoke(args) => {
            let value = load_json_object(args.args.as_deref(), stdin, "--args")?;
            let result = client.invoke(&args.command, value).await?;
            emit_json(stdout, &result, pretty)
        }
        Command::Commands(args) => cmd_commands(&client, args, stdout, pretty).await,
        Command::Schema(args) => cmd_schema(&client, args, stdout, pretty).await,
        Command::Requests(args) => cmd_requests(&client, args, stdin, stdout, pretty).await,
        Command::Proxy(args) => cmd_proxy(&client, args, stdout, pretty).await,
        Command::Intercept(args) => cmd_intercept(&client, args, stdin, stdout, pretty).await,
        Command::Replay(args) => cmd_replay(&client, args, stdin, stdout, pretty).await,
        Command::Site(args) => cmd_site(&client, args, stdout, pretty).await,
        Command::Scope(args) => cmd_scope(&client, args, stdin, stdout, pretty).await,
        Command::Pipeline(args) => cmd_pipeline(&client, args, stdin, stdout, pretty).await,
        Command::Watch(_) => unreachable!("watch handled above"),
    }
}
