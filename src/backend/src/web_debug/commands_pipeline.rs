//! 流水线命令的调试桥分发（保持 commands.rs 体量）。

use serde_json::Value;
use tauri::State;

use crate::{commands, state::AppState};

use super::support::{optional, parse, serialize};

pub const SUPPORTED: [&str; 9] = [
    "pipeline_validate",
    "pipeline_test_run",
    "pipeline_compile_script",
    "pipeline_go_available",
    "pipeline_inject_run",
    "pipeline_export_yaml",
    "pipeline_import_yaml",
    "pipeline_set_trace",
    "pipeline_manual_run",
];

pub async fn dispatch(
    state: State<'_, AppState>,
    name: &str,
    args: Value,
) -> Result<Value, String> {
    match name {
        "pipeline_validate" => serialize(commands::pipeline::pipeline_validate(parse(
            &args, "config",
        )?)?),
        "pipeline_test_run" => {
            serialize(commands::pipeline::pipeline_test_run(state, parse(&args, "input")?).await?)
        }
        "pipeline_compile_script" => serialize(
            commands::pipeline::pipeline_compile_script(state, parse(&args, "script")?).await?,
        ),
        "pipeline_go_available" => serialize(commands::pipeline::pipeline_go_available().await),
        "pipeline_set_trace" => serialize(commands::pipeline::pipeline_set_trace(
            state,
            parse(&args, "enabled")?,
        )),
        "pipeline_inject_run" => {
            serialize(commands::pipeline::pipeline_inject_run(state, parse(&args, "input")?).await?)
        }
        "pipeline_export_yaml" => serialize(commands::pipeline::pipeline_export_yaml(
            parse(&args, "config")?,
            parse(&args, "kind")?,
            optional(&args, "graphId")?,
        )?),
        "pipeline_import_yaml" => serialize(commands::pipeline::pipeline_import_yaml(
            parse(&args, "yaml")?,
            parse(&args, "current")?,
            optional(&args, "mode")?,
        )?),
        "pipeline_manual_run" => serialize(
            commands::pipeline_manual::pipeline_manual_run(state, parse(&args, "input")?).await?,
        ),
        other => Err(format!("unsupported pipeline command: {other}")),
    }
}
