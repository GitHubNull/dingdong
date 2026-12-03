//! Windows 实现：全部经 PowerShell `-EncodedCommand` 执行（UTF-16LE+Base64），
//! 不落 `.ps1` 文件——规避杀毒软件清理脚本文件与多嵌套引号问题。
//! `New-NetFirewallRule` 属 Win8+/Win10+ 内置 cmdlet，规则同时设置 Name 与
//! DisplayName，便于 netsh / PowerShell 两条路径查询。

use std::process::Stdio;
use std::time::Duration;

use tokio::process::Command;
use tracing::warn;

use super::{build_elevate_script, build_rule_script, encode_ps_command, output_has_exe};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const ELEVATE_TIMEOUT: Duration = Duration::from_secs(120);

fn powershell() -> Command {
    let mut command = Command::new("powershell");
    command
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .kill_on_drop(true);
    command
}

/// 查询规则是否指向当前 exe（输出为规则 Program 字段，逐行路径）。
pub async fn rule_present(exe: &str) -> bool {
    let script = format!(
        "(Get-NetFirewallRule -Name '{name}' -ErrorAction SilentlyContinue | \
         Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue).Program",
        name = super::RULE_NAME,
    );
    let output = powershell()
        .arg("-EncodedCommand")
        .arg(encode_ps_command(&script))
        .output()
        .await;
    match output {
        Ok(output) => output_has_exe(&String::from_utf8_lossy(&output.stdout), exe),
        Err(error) => {
            warn!(%error, "failed to query firewall rule");
            false
        }
    }
}

/// 经一次 UAC 提权添加/修复放行规则；UAC 取消或失败只记日志，由调用方重查状态定论。
pub async fn request_add_rule(exe: &str) {
    let inner = encode_ps_command(&build_rule_script(exe));
    let outer = encode_ps_command(&build_elevate_script(&inner));
    let result = tokio::time::timeout(
        ELEVATE_TIMEOUT,
        powershell()
            .arg("-EncodedCommand")
            .arg(outer)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status(),
    )
    .await;
    match result {
        Ok(Ok(status)) if !status.success() => {
            warn!(
                code = status.code().unwrap_or(-1),
                "firewall elevation cancelled or failed"
            );
        }
        Ok(Ok(_)) => {}
        Ok(Err(error)) => warn!(%error, "failed to launch elevated firewall helper"),
        Err(_) => warn!("firewall elevation timed out"),
    }
}
