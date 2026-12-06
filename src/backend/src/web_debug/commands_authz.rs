//! 调试桥权限测试命令分发：与 commands.rs 主表分离以满足行数门禁。
//! 只读命令 + 测试动作（start/cancel）；写类/导入导出/报告不在白名单。

use tauri::State;

use super::support::{optional, parse, serialize};
use crate::commands;
use crate::state::AppState;

/// 桥内支持的权限测试命令。
pub const SUPPORTED: &[&str] = &[
    "authz_list_targets",
    "authz_get_target",
    "authz_list_all_results",
    "authz_list_rules",
    "authz_get_config",
    "authz_list_runs",
    "authz_list_results",
    "authz_get_result_detail",
    "authz_start_run",
    "authz_cancel_run",
    "authz_list_scope_entries",
    "authz_get_auto_state",
    "authz_list_dedup_configs",
    "authz_list_api_rules",
    "authz_test_api_rule",
    "authz_get_test_info",
];

/// 分发（调用方已确认 name ∈ SUPPORTED）。
pub async fn dispatch(
    state: State<'_, AppState>,
    name: &str,
    args: serde_json::Value,
) -> Result<serde_json::Value, String> {
    match name {
        "authz_list_targets" => serialize(commands::authz::authz_list_targets(state).await?),
        "authz_get_target" => {
            serialize(commands::authz::authz_get_target(state, parse(&args, "id")?).await?)
        }
        "authz_list_all_results" => serialize(
            commands::authz::authz_list_all_results(
                state,
                optional(&args, "target_id")?,
                optional(&args, "limit")?,
            )
            .await?,
        ),
        "authz_list_rules" => serialize(commands::authz::authz_list_rules(state).await?),
        "authz_get_config" => serialize(commands::authz::authz_get_config(state).await?),
        "authz_list_runs" => {
            serialize(commands::authz::authz_list_runs(state, optional(&args, "limit")?).await?)
        }
        "authz_list_results" => {
            serialize(commands::authz::authz_list_results(state, parse(&args, "run_id")?).await?)
        }
        "authz_get_result_detail" => {
            serialize(commands::authz::authz_get_result_detail(state, parse(&args, "id")?).await?)
        }
        "authz_start_run" => {
            serialize(commands::authz::authz_start_run(state, parse(&args, "params")?).await?)
        }
        "authz_cancel_run" => {
            serialize(commands::authz::authz_cancel_run(state, parse(&args, "run_id")?).await?)
        }
        "authz_list_scope_entries" => {
            serialize(commands::authz_ext::authz_list_scope_entries(state).await?)
        }
        "authz_get_auto_state" => {
            serialize(commands::authz_ext::authz_get_auto_state(state).await?)
        }
        "authz_list_dedup_configs" => {
            serialize(commands::authz_ext::authz_list_dedup_configs(state).await?)
        }
        "authz_list_api_rules" => {
            serialize(commands::authz_ext::authz_list_api_rules(state).await?)
        }
        "authz_test_api_rule" => serialize(commands::authz_ext::authz_test_api_rule(
            state,
            parse(&args, "rule")?,
            optional(&args, "path")?.unwrap_or_default(),
            optional(&args, "query")?.unwrap_or_default(),
            optional(&args, "headers")?.unwrap_or_default(),
            optional(&args, "body")?.unwrap_or_default(),
            optional(&args, "content_type")?.unwrap_or_default(),
        )?),
        "authz_get_test_info" => serialize(commands::authz_ext::authz_get_test_info(state).await?),
        _ => Err(format!("unsupported authz web debug command: {name}")),
    }
}
