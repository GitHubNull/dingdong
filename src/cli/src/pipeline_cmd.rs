//! Pipeline subcommand mapping to bridge invoke commands and argument building.

use std::io::Read;

use serde_json::{json, Map, Value};

use crate::args::{DirectionArg, PipelineCommand, PipelineCommon};
use crate::error::CliError;
use crate::input::{load_json, load_json_object_required, read_spec_text, require_object};

fn resolve_passthrough<R: Read + ?Sized>(
    common: &PipelineCommon,
    convenience_used: bool,
    stdin: &mut R,
) -> Result<Option<Value>, CliError> {
    let Some(spec) = &common.args else {
        return Ok(None);
    };
    if convenience_used {
        return Err(CliError::usage(
            "--args cannot be combined with convenience flags for this pipeline subcommand",
        ));
    }
    let value = load_json(spec, stdin, "--args")?;
    Ok(Some(require_object(value, "--args")?))
}

fn required_flag<'a>(
    value: &'a Option<String>,
    flag: &str,
    subcommand: &str,
) -> Result<&'a str, CliError> {
    value
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .ok_or_else(|| {
            CliError::usage(format!(
                "pipeline {subcommand} requires {flag} (or use --args with a JSON object)"
            ))
        })
}

fn load_scripts<R: Read + ?Sized>(spec: &str, stdin: &mut R) -> Result<Value, CliError> {
    let scripts = load_json(spec, stdin, "--scripts")?;
    if !scripts.is_array() {
        return Err(CliError::usage("--scripts must be a JSON array"));
    }
    Ok(scripts)
}

/// Map a `pipeline` subcommand to `(invoke command name, args object)`.
pub fn build_pipeline_call<R: Read + ?Sized>(
    command: &PipelineCommand,
    stdin: &mut R,
) -> Result<(&'static str, Value), CliError> {
    match command {
        PipelineCommand::Validate { common, config } => {
            let used = config.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_validate", args));
            }
            let config_spec = required_flag(config, "--config <json|@file>", "validate")?;
            let config_value = load_json_object_required(config_spec, stdin, "--config")?;
            Ok(("pipeline_validate", json!({ "config": config_value })))
        }
        PipelineCommand::Test {
            common,
            graph,
            direction,
            method,
            url,
            body_base64,
            status_code,
            headers,
            scripts,
        } => {
            let used = graph.is_some()
                || direction.is_some()
                || method.is_some()
                || url.is_some()
                || body_base64.is_some()
                || status_code.is_some()
                || headers.is_some()
                || scripts.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_test_run", args));
            }
            let graph_spec = required_flag(graph, "--graph <json|@file>", "test")?;
            let graph_value = load_json_object_required(graph_spec, stdin, "--graph")?;
            let method = required_flag(method, "--method <METHOD>", "test")?;
            let url = required_flag(url, "--url <URL>", "test")?;
            let direction = direction.unwrap_or(DirectionArg::Request);
            let mut input = Map::new();
            input.insert("graph".to_string(), graph_value);
            if let Some(spec) = scripts {
                input.insert("scripts".to_string(), load_scripts(spec, stdin)?);
            }
            input.insert("direction".to_string(), json!(direction.as_str()));
            input.insert("method".to_string(), json!(method));
            input.insert("url".to_string(), json!(url));
            if let Some(code) = status_code {
                input.insert("statusCode".to_string(), json!(code));
            }
            if let Some(spec) = headers {
                let headers_value = load_json_object_required(spec, stdin, "--headers")?;
                input.insert("headers".to_string(), headers_value);
            }
            input.insert(
                "bodyBase64".to_string(),
                json!(body_base64.clone().unwrap_or_default()),
            );
            Ok((
                "pipeline_test_run",
                json!({ "input": Value::Object(input) }),
            ))
        }
        PipelineCommand::Run {
            common,
            graph,
            node_id,
            scripts,
        } => {
            let used = graph.is_some() || node_id.is_some() || scripts.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_inject_run", args));
            }
            let graph_spec = required_flag(graph, "--graph <json|@file>", "run")?;
            let graph_value = load_json_object_required(graph_spec, stdin, "--graph")?;
            let node_id = required_flag(node_id, "--node-id <ID>", "run")?;
            let mut input = Map::new();
            input.insert("graph".to_string(), graph_value);
            input.insert("nodeId".to_string(), json!(node_id));
            if let Some(spec) = scripts {
                input.insert("scripts".to_string(), load_scripts(spec, stdin)?);
            }
            Ok((
                "pipeline_inject_run",
                json!({ "input": Value::Object(input) }),
            ))
        }
        PipelineCommand::Trace { common, enabled } => {
            let used = enabled.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_set_trace", args));
            }
            let enabled = enabled.ok_or_else(|| {
                CliError::usage(
                    "pipeline trace requires --enabled <true|false> (or use --args with a JSON object)",
                )
            })?;
            Ok(("pipeline_set_trace", json!({ "enabled": enabled })))
        }
        PipelineCommand::Export {
            common,
            config,
            kind,
            graph_id,
        } => {
            let used = config.is_some() || kind.is_some() || graph_id.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_export_yaml", args));
            }
            let config_spec = required_flag(config, "--config <json|@file>", "export")?;
            let config_value = load_json_object_required(config_spec, stdin, "--config")?;
            let kind = required_flag(kind, "--kind <graph|config>", "export")?;
            if kind != "graph" && kind != "config" {
                return Err(CliError::usage(format!(
                    "pipeline export --kind must be 'graph' or 'config', got '{kind}'"
                )));
            }
            let mut args = Map::new();
            args.insert("config".to_string(), config_value);
            args.insert("kind".to_string(), json!(kind));
            if let Some(graph_id) = graph_id
                .as_deref()
                .map(str::trim)
                .filter(|id| !id.is_empty())
            {
                args.insert("graphId".to_string(), json!(graph_id));
            }
            Ok(("pipeline_export_yaml", Value::Object(args)))
        }
        PipelineCommand::Import {
            common,
            yaml,
            current,
            mode,
        } => {
            let used = yaml.is_some() || current.is_some() || mode.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_import_yaml", args));
            }
            let yaml_spec = required_flag(yaml, "--yaml <yaml|@file|->", "import")?;
            let yaml_text = read_spec_text(yaml_spec, stdin, "--yaml")?;
            let current_spec = required_flag(current, "--current <json|@file>", "import")?;
            let current_value = load_json_object_required(current_spec, stdin, "--current")?;
            if let Some(mode) = mode
                .as_deref()
                .map(str::trim)
                .filter(|mode| !mode.is_empty())
            {
                if mode != "merge" && mode != "replace" {
                    return Err(CliError::usage(format!(
                        "pipeline import --mode must be 'merge' or 'replace', got '{mode}'"
                    )));
                }
            }
            let mut args = Map::new();
            args.insert("yaml".to_string(), json!(yaml_text));
            args.insert("current".to_string(), current_value);
            if let Some(mode) = mode
                .as_deref()
                .map(str::trim)
                .filter(|mode| !mode.is_empty())
            {
                args.insert("mode".to_string(), json!(mode));
            }
            Ok(("pipeline_import_yaml", Value::Object(args)))
        }
        PipelineCommand::Manual {
            common,
            request_id,
            side,
            graph_id,
        } => {
            let used = request_id.is_some() || side.is_some() || graph_id.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_manual_run", args));
            }
            let request_id = request_id.ok_or_else(|| {
                CliError::usage(
                    "pipeline manual requires --request-id <ID> (or use --args with a JSON object)",
                )
            })?;
            if request_id <= 0 {
                return Err(CliError::usage(
                    "pipeline manual --request-id must be a positive integer",
                ));
            }
            let side = side.ok_or_else(|| {
                CliError::usage(
                    "pipeline manual requires --side <request|response> (or use --args with a JSON object)",
                )
            })?;
            let graph_id = required_flag(graph_id, "--graph-id <ID>", "manual")?;
            let input = json!({
                "requestId": request_id,
                "side": side.as_str(),
                "graphId": graph_id,
            });
            Ok(("pipeline_manual_run", json!({ "input": input })))
        }
        PipelineCommand::CompileScript { common, script } => {
            let used = script.is_some();
            if let Some(args) = resolve_passthrough(common, used, stdin)? {
                return Ok(("pipeline_compile_script", args));
            }
            let script_spec = required_flag(script, "--script <json|@file>", "compile-script")?;
            let script_value = load_json_object_required(script_spec, stdin, "--script")?;
            Ok(("pipeline_compile_script", json!({ "script": script_value })))
        }
        PipelineCommand::GoAvailable { common } => {
            if let Some(args) = resolve_passthrough(common, false, stdin)? {
                return Ok(("pipeline_go_available", args));
            }
            Ok(("pipeline_go_available", json!({})))
        }
    }
}
