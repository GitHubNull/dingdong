//! Windows 防火墙程序级放行规则：按当前 exe 放行全部 TCP 入站端口，
//! 同时覆盖代理监听与 CA 下载端点。非 Windows 平台 `supported=false`，命令返回未支持。

use std::path::{Path, PathBuf};

#[cfg(any(windows, test))]
use base64::engine::general_purpose::STANDARD;
#[cfg(any(windows, test))]
use base64::Engine as _;
use serde::{Deserialize, Serialize};

#[cfg(windows)]
mod windows;

/// 规则名：netsh `name=` 与 PowerShell `-Name`/`-DisplayName` 共用同一值。
#[cfg(any(windows, test))]
pub const RULE_NAME: &str = "Dingdong";
const MARKER_FILE: &str = "firewall.yaml";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FirewallStatus {
    pub supported: bool,
    pub rule_present: bool,
    pub exe_path: String,
    pub auto_prompted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Marker {
    version: u32,
    #[serde(default)]
    auto_prompted_exe: Option<String>,
}

impl Default for Marker {
    fn default() -> Self {
        Self {
            version: 1,
            auto_prompted_exe: None,
        }
    }
}

fn current_exe() -> String {
    std::env::current_exe()
        .map(|path| path.display().to_string())
        .unwrap_or_default()
}

fn marker_path(config_dir: &Path) -> PathBuf {
    config_dir.join(MARKER_FILE)
}

fn load_marker(config_dir: &Path) -> Marker {
    crate::utils::config_io::read_yaml_file(
        &marker_path(config_dir),
        crate::utils::config_io::MAX_CONFIG_BYTES,
    )
    .ok()
    .flatten()
    .unwrap_or_default()
}

fn save_auto_prompted(config_dir: &Path, exe: &str) -> Result<(), String> {
    let marker = Marker {
        version: 1,
        auto_prompted_exe: Some(exe.to_string()),
    };
    crate::utils::config_io::write_yaml_atomic(&marker_path(config_dir), &marker)
}

pub async fn status(config_dir: &Path) -> FirewallStatus {
    let exe = current_exe();
    let auto_prompted = load_marker(config_dir)
        .auto_prompted_exe
        .as_deref()
        .is_some_and(|value| value.eq_ignore_ascii_case(&exe));
    #[cfg(windows)]
    let rule_present = windows::rule_present(&exe).await;
    #[cfg(not(windows))]
    let rule_present = false;
    FirewallStatus {
        supported: cfg!(windows),
        rule_present,
        exe_path: exe,
        auto_prompted,
    }
}

/// 请求添加（或修复）放行规则，由 Windows 弹出一次 UAC。
/// `auto=true` 表示由代理启动自动触发：先落标记，之后无论用户是否授权都不再自动打扰。
/// UAC 取消不算错误——调用方按返回的 `rule_present == false` 呈现「未放行」。
pub async fn ensure(config_dir: &Path, auto: bool) -> Result<FirewallStatus, String> {
    let exe = current_exe();
    if auto {
        save_auto_prompted(config_dir, &exe)?;
    }
    #[cfg(windows)]
    {
        windows::request_add_rule(&exe).await;
        Ok(status(config_dir).await)
    }
    #[cfg(not(windows))]
    {
        let _ = exe;
        Err("当前平台不支持防火墙规则管理".to_string())
    }
}

/// PowerShell 单引号字符串转义。
#[cfg(any(windows, test))]
fn escape_ps_single(value: &str) -> String {
    value.replace('\'', "''")
}

/// 提权后执行的规则脚本：先删自己名下（内部 Name=`Dingdong`）的旧规则再添加，
/// 覆盖升级后 exe 路径变化的场景；按 Name 而非 DisplayName 删除，不连带清除系统
/// 为旧版本副本自动生成的同名放行规则（Windows 11 实机 E2E 观察）。
#[cfg(any(windows, test))]
pub(crate) fn build_rule_script(exe: &str) -> String {
    let quoted = escape_ps_single(exe);
    format!(
        "$ErrorActionPreference = 'Stop'\r\n\
         Get-NetFirewallRule -Name '{name}' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue\r\n\
         New-NetFirewallRule -Name '{name}' -DisplayName '{name}' -Direction Inbound -Action Allow -Program '{quoted}' -Protocol TCP -Profile Any | Out-Null\r\n\r\n\
         exit 0\r\n",
        name = RULE_NAME,
    )
}

/// 外层提权脚本：`Start-Process -Verb RunAs` 拉起内层脚本并等待其结束（单次 UAC）。
/// 内层程序同样用绝对路径，避免 PATH 被裁剪的机器上 `Start-Process` 解析失败。
/// 用户取消 UAC 时 Start-Process 抛异常，以非零退出码收场。
#[cfg(any(windows, test))]
pub(crate) fn build_elevate_script(inner_encoded: &str, powershell: &str) -> String {
    let quoted = escape_ps_single(powershell);
    format!(
        "$inner = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand {inner_encoded}'\r\n\
         try {{ $process = Start-Process '{quoted}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList $inner; exit $process.ExitCode }} catch {{ exit 1 }}\r\n"
    )
}

/// PowerShell `-EncodedCommand` 要求 UTF-16LE + Base64。
#[cfg(any(windows, test))]
pub(crate) fn encode_ps_command(script: &str) -> String {
    let utf16: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    STANDARD.encode(utf16)
}

/// 规则输出（PowerShell 打印的 Program 路径）是否包含当前 exe。
/// 大小写不敏感，不依赖本地化的标签文案。
#[cfg(any(windows, test))]
pub(crate) fn output_has_exe(stdout: &str, exe: &str) -> bool {
    if exe.is_empty() {
        return false;
    }
    stdout.to_lowercase().contains(&exe.to_lowercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_match_is_case_insensitive() {
        let stdout = "C:\\Program Files\\Dingdong\\dingdong.exe\r\n";
        assert!(output_has_exe(
            stdout,
            "c:\\program files\\dingdong\\DINGDONG.exe"
        ));
        assert!(!output_has_exe(stdout, "C:\\Other\\app.exe"));
        assert!(!output_has_exe(
            "",
            "C:\\Program Files\\Dingdong\\dingdong.exe"
        ));
        assert!(!output_has_exe(stdout, ""));
    }

    #[test]
    fn rule_script_replaces_old_rule_and_escapes_quotes() {
        let script = build_rule_script("C:\\Users\\O'Brien\\app.exe");
        assert!(script.contains("Get-NetFirewallRule -Name 'Dingdong'"));
        assert!(!script.contains("Get-NetFirewallRule -DisplayName"));
        assert!(script.contains("Remove-NetFirewallRule"));
        assert!(script.contains("New-NetFirewallRule"));
        assert!(script.contains("-DisplayName 'Dingdong'"));
        assert!(script.contains("-Direction Inbound"));
        assert!(script.contains("-Action Allow"));
        assert!(script.contains("-Protocol TCP"));
        assert!(script.contains("-Profile Any"));
        assert!(script.contains("O''Brien"));
        assert!(!script.contains("O'Brien"));
    }

    #[test]
    fn elevate_script_embeds_encoded_payload_and_absolute_powershell() {
        let inner = encode_ps_command(build_rule_script("C:\\app.exe").as_str());
        let ps = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
        let outer = build_elevate_script(&inner, ps);
        assert!(outer.contains("-Verb RunAs"));
        assert!(outer.contains("-EncodedCommand"));
        assert!(outer.contains(&inner));
        assert!(outer.contains("-Wait"));
        assert!(outer.contains(&format!("Start-Process '{ps}'")));
    }

    #[test]
    fn encoded_command_is_utf16le_base64() {
        assert_eq!(encode_ps_command("a"), "YQA=");
        let decoded = STANDARD
            .decode(encode_ps_command("New-NetFirewallRule"))
            .unwrap();
        let units: Vec<u16> = decoded
            .chunks_exact(2)
            .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
            .collect();
        assert_eq!(String::from_utf16(&units).unwrap(), "New-NetFirewallRule");
    }

    #[test]
    fn marker_round_trip_and_case_insensitive_match() {
        let temp = tempfile::tempdir().unwrap();
        assert!(load_marker(temp.path()).auto_prompted_exe.is_none());
        save_auto_prompted(temp.path(), "C:\\Apps\\Dingdong.exe").unwrap();
        let marker = load_marker(temp.path());
        assert_eq!(marker.version, 1);
        assert_eq!(
            marker.auto_prompted_exe.as_deref(),
            Some("C:\\Apps\\Dingdong.exe")
        );
        assert!(marker
            .auto_prompted_exe
            .as_deref()
            .is_some_and(|value| value.eq_ignore_ascii_case("c:\\apps\\dingdong.exe")));
    }
}
