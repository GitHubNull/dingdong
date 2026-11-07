//! 桌面侧经 ADB 一键把根 CA 写入手机系统证书区（对标 Reqable 的 ADB 安装）。
//!
//! 前提：手机已开启 USB/无线调试并授权本机，且满足以下任一条件：
//!   - 设备已 root（`adb shell su` 可用，Magisk 等）——优先尝试；
//!   - userdebug/模拟器（`adb root` + `adb remount` 可用）。
//!
//! Android 10+ 动态分区只读时经 tmpfs 覆盖层写入（重启后失效，结果中
//! `persistent=false` 明示）。adb 取自系统 PATH，不捆绑二进制。

use std::time::Duration;

use serde::Serialize;
use tokio::process::Command;

use crate::cert::subject_hash_old_pem;

const ADB_TIMEOUT: Duration = Duration::from_secs(30);
const CA_DIR: &str = "/system/etc/security/cacerts";
const WORK_DIR: &str = "/data/local/tmp/dingdong_ca";

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbStep {
    pub name: String,
    pub command: String,
    pub ok: bool,
    pub output: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbInstallResult {
    pub success: bool,
    /// true=直写/重挂载（随重启保留）；false=tmpfs 覆盖层（重启后失效）。
    pub persistent: bool,
    pub message: String,
    pub steps: Vec<AdbStep>,
}

pub async fn install_ca_system(ca_pem: &str) -> AdbInstallResult {
    let mut steps = Vec::new();

    let device = match pick_device(&mut steps).await {
        Ok(device) => device,
        Err(message) => {
            return AdbInstallResult {
                success: false,
                persistent: false,
                message,
                steps,
            }
        }
    };

    let hash = match subject_hash_old_pem(ca_pem) {
        Ok(hash) => hash,
        Err(error) => {
            return AdbInstallResult {
                success: false,
                persistent: false,
                message: format!("无法解析根 CA：{error}"),
                steps,
            }
        }
    };
    let file_name = format!("{hash}.0");

    let der = match pem_to_der(ca_pem) {
        Some(der) => der,
        None => {
            return AdbInstallResult {
                success: false,
                persistent: false,
                message: "无法解析根 CA PEM".to_string(),
                steps,
            }
        }
    };

    // 本地临时文件 → push 到设备临时区（扁平路径：/data/local/tmp 可被 shell 写入；
    // 不使用子目录，避免移动端 root 流程留下的 root 属主目录导致 push 权限拒绝）。
    let tmp = std::env::temp_dir().join(&file_name);
    let staged = format!("/data/local/tmp/{file_name}");
    let (success, persistent) = match std::fs::write(&tmp, &der) {
        Ok(()) => {
            let pushed = run_step(
                &mut steps,
                "推送证书到设备",
                &device,
                &["push", tmp.to_string_lossy().as_ref(), &staged],
            )
            .await;
            if pushed {
                install_on_device(&mut steps, &device, &file_name, &staged).await
            } else {
                (false, false)
            }
        }
        Err(error) => {
            steps.push(AdbStep {
                name: "准备本地证书文件".to_string(),
                command: tmp.display().to_string(),
                ok: false,
                output: error.to_string(),
            });
            (false, false)
        }
    };
    let _ = std::fs::remove_file(&tmp);

    let message = if success {
        match persistent {
            true => format!("CA 已写入系统证书区（{file_name}），随重启保留。"),
            false => format!(
                "CA 已写入系统证书区（{file_name}），经覆盖层写入，重启设备后失效需重新执行。"
            ),
        }
    } else {
        "未能写入系统证书区：设备未 root 且不支持 adb root，或写入被系统拒绝。".to_string()
    };

    AdbInstallResult {
        success,
        persistent,
        message,
        steps,
    }
}

/// 在设备上执行安装（root / adb root 两条路径），返回 (成功, 是否持久)。
async fn install_on_device(
    steps: &mut Vec<AdbStep>,
    device: &str,
    file_name: &str,
    staged: &str,
) -> (bool, bool) {
    let target = format!("{CA_DIR}/{file_name}");

    // 路径 A：设备已 root（Magisk 等），su 可用。挂载命令经 nsenter 进全局挂载
    // 命名空间（toybox 自带 nsenter），否则系统其他进程看不见写入的证书。
    // 注意：toybox nsenter 会在整条命令行继续解析选项（命令名后的 -o/-t/-l 会被
    // 吃掉），每个 nsenter 都必须加 -- 终止选项解析。
    if adb_shell(device, "su -c id").await.0 {
        let remount = "su -c \"nsenter -t 1 -m -- mount -o rw,remount /system || \
                       nsenter -t 1 -m -- mount -o rw,remount /\"";
        let remounted = run_step(steps, "尝试可写重挂载", device, &["shell", remount]).await;
        // remount 返回成功不代表 /system 真的可写（动态分区上 remount / 可能成功
        // 而 /system 仍是只读），直写失败必须回落到覆盖层路径。
        let mut ok = false;
        if remounted {
            let write = format!(
                "su -c \"nsenter -t 1 -m -- cp {staged} {target} && \
                 nsenter -t 1 -m -- chmod 644 {target} && \
                 nsenter -t 1 -m -- chcon u:object_r:system_file:s0 {target}\""
            );
            ok = run_step(steps, "写入系统证书区", device, &["shell", &write]).await;
            let verify = format!("su -c \"nsenter -t 1 -m -- ls -l {target}\"");
            run_step(steps, "校验安装结果", device, &["shell", &verify]).await;
        }
        if ok {
            // 直写可能落进了上次遗留的 tmpfs 覆盖层（cacerts 有独立挂载），
            // 那种情况并不随重启保留，必须按挂载实况纠正 persistent 标记。
            let check = format!("su -c \"nsenter -t 1 -m -- grep -c ' {CA_DIR} ' /proc/mounts\"");
            let (check_ok, check_out) = adb(device, &["shell", &check]).await;
            let on_overlay = check_ok && check_out.trim() != "0";
            return (true, !on_overlay);
        }
        // 备份必须在挂载覆盖层之前做：挂载后 CA_DIR 已是空 tmpfs，再拷就是空的。
        // 覆盖层里的文件带 tmpfs 标签，App 进程读不到（ SELinux 拒绝），
        // 还原后必须 chcon -R 回 system_file。
        let backup = format!(
            "su -c \"nsenter -t 1 -m -- mkdir -p {WORK_DIR}/orig && \
             nsenter -t 1 -m -- cp {CA_DIR}/* {WORK_DIR}/orig/\""
        );
        run_step(steps, "备份原系统证书", device, &["shell", &backup]).await;
        let overlay = format!("su -c \"nsenter -t 1 -m -- mount -t tmpfs tmpfs {CA_DIR}\"");
        run_step(steps, "挂载覆盖层", device, &["shell", &overlay]).await;
        let restore = format!(
            "su -c \"nsenter -t 1 -m -- cp {WORK_DIR}/orig/* {CA_DIR}/ && \
             nsenter -t 1 -m -- chcon -R u:object_r:system_file:s0 {CA_DIR}\""
        );
        run_step(steps, "还原原系统证书", device, &["shell", &restore]).await;
        let write = format!(
            "su -c \"nsenter -t 1 -m -- cp {staged} {target} && \
             nsenter -t 1 -m -- chmod 644 {target} && \
             (nsenter -t 1 -m -- chcon u:object_r:system_file:s0 {target} || true)\""
        );
        let ok = run_step(steps, "写入系统证书区", device, &["shell", &write]).await;
        let verify = format!("su -c \"nsenter -t 1 -m -- ls -l {target}\"");
        run_step(steps, "校验安装结果", device, &["shell", &verify]).await;
        return (ok, false);
    }

    // 路径 B：userdebug/模拟器，adb root + remount。
    if run_step(steps, "切换 adb root", device, &["root"]).await {
        // adb root 会重启 adbd，稍等其回到 online。
        for _ in 0..10 {
            tokio::time::sleep(Duration::from_millis(500)).await;
            if run_step(steps, "检测设备在线", device, &["wait-for-device"]).await {
                break;
            }
        }
        if run_step(steps, "重挂载系统分区", device, &["remount"]).await {
            let ok = run_step(steps, "写入系统证书区", device, &["push", staged, &target]).await;
            run_step(
                steps,
                "校验安装结果",
                device,
                &["shell", &format!("ls -l {target}")],
            )
            .await;
            let _ = adb(device, &["shell", &format!("chmod 644 {target}")]).await;
            return (ok, true);
        }
    }

    (false, false)
}

/// `adb devices` 选出唯一已授权设备，并把结果记入 steps。
async fn pick_device(steps: &mut Vec<AdbStep>) -> Result<String, String> {
    let output = match adb_raw(&["devices"]).await {
        Ok(output) => output,
        Err(message) => {
            steps.push(AdbStep {
                name: "检测 adb".to_string(),
                command: "adb devices".to_string(),
                ok: false,
                output: message.clone(),
            });
            return Err(message);
        }
    };
    steps.push(AdbStep {
        name: "检测 adb".to_string(),
        command: "adb devices".to_string(),
        ok: true,
        output: String::from_utf8_lossy(&output.stdout).trim().to_string(),
    });

    let devices = parse_authorized_devices(&String::from_utf8_lossy(&output.stdout));
    match devices.len() {
        0 => Err("未检测到已授权的设备：请连接手机、开启 USB/无线调试并确认授权弹窗。".to_string()),
        1 => Ok(devices[0].clone()),
        _ => Err(format!(
            "检测到多台设备（{}），请先断开其他设备只保留目标手机。",
            devices.join(", ")
        )),
    }
}

/// 解析 `adb devices` 输出：仅保留状态为 device（已授权在线）的序列号。
fn parse_authorized_devices(output: &str) -> Vec<String> {
    output
        .lines()
        .skip(1)
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let serial = parts.next()?;
            let state = parts.next()?;
            (state == "device").then(|| serial.to_string())
        })
        .collect()
}

async fn adb_raw(args: &[&str]) -> Result<std::process::Output, String> {
    let result = Command::new("adb")
        .args(args)
        .output()
        .await
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                "未找到 adb：请安装 Android platform-tools 并加入 PATH。".to_string()
            } else {
                format!("adb 执行失败：{error}")
            }
        })?;
    Ok(result)
}

/// 执行 adb 命令（自动加 -s 设备前缀）并返回 (exit==0, stdout+stderr)。
async fn adb(device: &str, args: &[&str]) -> (bool, String) {
    let mut full: Vec<&str> = vec!["-s", device];
    full.extend_from_slice(args);
    match adb_raw_with_timeout(&full).await {
        Ok(output) => (
            output.status.success(),
            String::from_utf8_lossy(&output.stdout).to_string()
                + &String::from_utf8_lossy(&output.stderr),
        ),
        Err(message) => (false, message),
    }
}

async fn adb_raw_with_timeout(args: &[&str]) -> Result<std::process::Output, String> {
    let command = Command::new("adb").args(args).output();
    match tokio::time::timeout(ADB_TIMEOUT, command).await {
        Ok(result) => result.map_err(|error| format!("adb 执行失败：{error}")),
        Err(_) => Err("adb 执行超时".to_string()),
    }
}

/// 执行一步 adb 命令并记录步骤日志，返回是否成功。
async fn run_step(steps: &mut Vec<AdbStep>, name: &str, device: &str, args: &[&str]) -> bool {
    let command = format!("adb -s {device} {}", args.join(" "));
    let (ok, output) = adb(device, args).await;
    steps.push(AdbStep {
        name: name.to_string(),
        command,
        ok,
        output: output.trim().chars().take(400).collect(),
    });
    ok
}

/// `adb shell <cmd>`：cmd 为完整 shell 语句（已自行处理好引号）。
async fn adb_shell(device: &str, command: &str) -> (bool, String) {
    let args = ["shell".to_string(), command.to_string()];
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    adb(device, &refs).await
}

fn pem_to_der(pem: &str) -> Option<Vec<u8>> {
    let (_, parsed) = x509_parser::pem::parse_x509_pem(pem.as_bytes()).ok()?;
    Some(parsed.contents.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_only_authorized_devices() {
        let output = "List of devices attached\n\
                      R5CRA1ABC\tdevice\n\
                      emulator-5554\toffline\n\
                      9a2b3c\tunauthorized\n\
                      \n";
        assert_eq!(parse_authorized_devices(output), vec!["R5CRA1ABC"]);
    }

    #[test]
    fn empty_list_when_nothing_attached() {
        assert!(parse_authorized_devices("List of devices attached\n").is_empty());
    }
}
