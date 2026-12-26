//! CLI 完整能力注册表：供 `/capabilities` 接口与 `dingdong-cli commands/schema` 消费。
//! 浏览器开发调试请求仍走 `web_debug::whitelist` 旧白名单；此处覆盖 CLI 的完整抓包测试能力。

mod dispatch;
mod registry_authz;
mod registry_core;
mod registry_misc;
mod registry_proxy;
#[cfg(test)]
mod tests;

use std::sync::OnceLock;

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
static CATALOG: OnceLock<serde_json::Value> = OnceLock::new();

pub(crate) use dispatch::{dispatch as dispatch_cli, supports as has_handler};

/// 是否属于 CLI 允许命令（以注册表为准）。
pub fn is_allowed(name: &str) -> bool {
    commands().iter().any(|command| command.name == name)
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
            all.sort_by(|left, right| {
                left.category
                    .cmp(right.category)
                    .then_with(|| left.name.cmp(right.name))
            });
            all
        })
        .as_slice()
}

/// `/capabilities` 响应体：`{"version":1,"commands":[...]}`。
pub fn catalog() -> serde_json::Value {
    CATALOG
        .get_or_init(|| serde_json::json!({ "version": 1, "commands": commands() }))
        .clone()
}

/// 按名称查找注册命令。
#[allow(dead_code)]
pub fn find(name: &str) -> Option<&'static CliCommand> {
    commands().iter().find(|command| command.name == name)
}
