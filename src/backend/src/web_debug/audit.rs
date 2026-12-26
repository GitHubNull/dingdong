//! CLI 控制面调用审计日志（target = `cli_audit`；不记录参数与 token）。

use std::net::IpAddr;
use std::time::Duration;

pub fn log_invoke(
    source: IpAddr,
    remote: bool,
    command: &str,
    ok: bool,
    error_code: Option<&str>,
    duration: Duration,
) {
    let duration_ms = duration.as_millis() as u64;
    if ok {
        tracing::info!(
            target: "cli_audit",
            command = %command,
            source = %source,
            remote,
            ok = true,
            duration_ms,
            "cli invoke"
        );
    } else {
        tracing::warn!(
            target: "cli_audit",
            command = %command,
            source = %source,
            remote,
            ok = false,
            error_code = %error_code.unwrap_or("command_failed"),
            duration_ms,
            "cli invoke failed"
        );
    }
}

pub fn log_denied(source: IpAddr, remote: bool, command: Option<&str>, code: &str) {
    tracing::warn!(
        target: "cli_audit",
        command = %command.unwrap_or("-"),
        source = %source,
        remote,
        ok = false,
        error_code = %code,
        "cli request denied"
    );
}
