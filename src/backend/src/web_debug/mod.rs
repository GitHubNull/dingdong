//! CLI / 调试桥服务：面向 AI 编程代理与生产抓包测试协助的本地/远程控制面。

mod audit;
mod capabilities;
mod commands;
pub(crate) mod commands_authz;
pub(crate) mod commands_pipeline;
pub(crate) mod commands_ws;
mod config;
mod event_bridge;
mod policy;
mod runtime;
mod server;
mod support;
mod whitelist;

#[cfg(test)]
mod tests;

use std::path::{Path, PathBuf};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::{rngs::OsRng, RngCore};

pub(crate) use runtime::CliRuntime;
pub use runtime::CliRuntimeSnapshot;

pub fn generate_token() -> String {
    let mut bytes = [0_u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

/// 本地 CLI 自动发现的运行时 bootstrap 文件（含随机 token，0600）。
pub(crate) fn runtime_bootstrap_path(config_dir: &Path) -> PathBuf {
    config_dir.join("cli.runtime.json")
}

/// dev 构建兼容旧浏览器调试桥（vite 中间件/ws-e2e）的镜像 bootstrap 路径。
pub(crate) fn legacy_bootstrap_path() -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    if let Some(path) = std::env::var_os("DINGDONG_WEB_DEBUG_CONFIG") {
        return Some(PathBuf::from(path));
    }
    Some(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("target")
            .join("dingdong-web-debug.json"),
    )
}
