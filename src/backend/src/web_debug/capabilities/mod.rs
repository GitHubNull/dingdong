//! CLI 完整能力注册表：供 `/capabilities` 接口与 `dingdong-cli commands/schema` 消费。
//! 浏览器开发调试请求仍走 `web_debug::whitelist` 旧白名单；此处覆盖全部 UI/抓包测试能力。

mod dispatch;
mod dispatch_local;
mod registry_authz;
mod registry_core;
mod registry_local;
mod registry_misc;
mod registry_proxy;
#[cfg(test)]
mod tests;

use std::sync::OnceLock;

use serde_json::Value;
use tauri::{AppHandle, State};

use crate::state::AppState;

/// 单条 CLI 能力描述。
#[derive(Clone, Copy, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliCommand {
    pub name: &'static str,
    pub category: &'static str,
    pub summary: &'static str,
    /// 合法 JSON 对象字符串，例如 `{}` 或 `{"limit":50}`。
    pub args_example: &'static str,
}

static COMMANDS: OnceLock<Vec<CliCommand>> = OnceLock::new();
static CATALOG: OnceLock<Value> = OnceLock::new();

/// 是否属于 CLI 允许命令（以注册表为准）。
pub fn is_allowed(name: &str) -> bool {
    commands().iter().any(|command| command.name == name)
}

/// 是否仅限本地回环调用（远程 token 调用会被拒绝）。
pub fn is_local_only(name: &str) -> bool {
    registry_local::COMMANDS
        .iter()
        .any(|command| command.name == name)
}

/// 是否由完整能力 dispatch 处理（含本地专属 UI 级能力）。
pub(crate) fn has_handler(name: &str) -> bool {
    dispatch::supports(name) || dispatch_local::supports_local(name)
}

/// 分发 CLI 允许命令（调用方已确认 `name` 属于注册表且通过访问策略）。
pub(crate) async fn dispatch_cli(
    state: State<'_, AppState>,
    app: AppHandle,
    name: &str,
    args: Value,
) -> Result<Value, String> {
    if dispatch::supports(name) {
        dispatch::dispatch(state, app, name, args).await
    } else if dispatch_local::supports_local(name) {
        dispatch_local::dispatch_local(state, app, name, args).await
    } else {
        Err(format!("unsupported cli command: {name}"))
    }
}

/// 稳定排序的全部注册命令（按 category、name）。
pub fn commands() -> &'static [CliCommand] {
    COMMANDS
        .get_or_init(|| {
            let mut all = Vec::new();
            all.extend_from_slice(registry_core::COMMANDS);
            all.extend_from_slice(registry_proxy::COMMANDS);
            all.extend_from_slice(registry_authz::COMMANDS);
            all.extend_from_slice(registry_misc::COMMANDS);
            all.extend_from_slice(registry_local::COMMANDS);
            all.sort_by(|left, right| {
                left.category
                    .cmp(right.category)
                    .then_with(|| left.name.cmp(right.name))
            });
            all
        })
        .as_slice()
}

/// `/capabilities` 响应体：`{"version":1,"commands":[{...,"localOnly":bool}]}`。
pub fn catalog() -> Value {
    CATALOG
        .get_or_init(|| {
            let commands: Vec<Value> = commands()
                .iter()
                .map(|command| {
                    serde_json::json!({
                        "name": command.name,
                        "category": command.category,
                        "summary": command.summary,
                        "argsExample": command.args_example,
                        "localOnly": is_local_only(command.name),
                    })
                })
                .collect();
            serde_json::json!({ "version": 1, "commands": commands })
        })
        .clone()
}

/// 按名称查找注册命令。
#[allow(dead_code)]
pub fn find(name: &str) -> Option<&'static CliCommand> {
    commands().iter().find(|command| command.name == name)
}
