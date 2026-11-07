use std::env;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};

use crate::dto::InstallResult;

const NICKNAME: &str = "Dingdong CA";
const SYSTEM_CERT: &str = "/usr/local/share/ca-certificates/dingdong.crt";

pub fn install(ca_path: &Path) -> InstallResult {
    let mut details = Vec::new();
    let certutil_ready = ensure_certutil(&mut details);
    let nss_ok = certutil_ready && install_nss(ca_path, &mut details);
    let system_ok = install_system(ca_path, &mut details);
    let success = nss_ok && system_ok;

    InstallResult {
        success,
        message: if success {
            "CA 已安装到 NSS（Chrome/Edge）和系统信任存储；请重启浏览器".to_string()
        } else {
            "CA 安装未完全成功，请查看详情；Firefox 仍需手动导入".to_string()
        },
        details: details.join("\n"),
    }
}

fn ensure_certutil(details: &mut Vec<String>) -> bool {
    if certutil_available() {
        details.push("certutil 已就绪".to_string());
        return true;
    }

    details.push("未找到 certutil，尝试通过 pkexec 安装 libnss3-tools".to_string());
    let _ = run(
        Command::new("pkexec").args(["apt-get", "install", "-y", "libnss3-tools"]),
        details,
    );

    let ready = certutil_available();
    details.push(if ready {
        "libnss3-tools 安装完成".to_string()
    } else {
        "certutil 仍不可用，请手动安装 libnss3-tools".to_string()
    });
    ready
}

/// `certutil -H` 只是打印帮助，退出码固定为 1；
/// 能成功启动进程就说明工具存在，不能把退出码当作检测结果。
fn certutil_available() -> bool {
    binary_available("certutil")
}

fn binary_available(program: &str) -> bool {
    Command::new(program)
        .arg("-H")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok()
}

fn nss_certificate_exists(nssdb: &str) -> bool {
    Command::new("certutil")
        .args(["-L", "-d", nssdb, "-n", NICKNAME])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

fn install_nss(ca_path: &Path, details: &mut Vec<String>) -> bool {
    let Some(home) = env::var_os("HOME").map(PathBuf::from) else {
        details.push("无法读取 HOME，跳过 NSS 安装".to_string());
        return false;
    };
    let nssdb = home.join(".pki").join("nssdb");
    if let Err(error) = std::fs::create_dir_all(&nssdb) {
        details.push(format!("创建 NSS 目录失败: {error}"));
        return false;
    }
    let nssdb_arg = format!("sql:{}", nssdb.display());

    if !nssdb.join("cert9.db").exists() {
        let _ = run(
            Command::new("certutil").args(["-N", "-d", nssdb_arg.as_str(), "--empty-password"]),
            details,
        );
    }

    if nss_certificate_exists(&nssdb_arg) {
        let _ = run(
            Command::new("certutil").args(["-D", "-d", nssdb_arg.as_str(), "-n", NICKNAME]),
            details,
        );
        details.push("已移除 NSS 中的旧 Dingdong CA".to_string());
    } else {
        details.push("NSS 中无旧 Dingdong CA，无需删除".to_string());
    }

    let added = run(
        Command::new("certutil")
            .args([
                "-A",
                "-d",
                nssdb_arg.as_str(),
                "-t",
                "C,,",
                "-n",
                NICKNAME,
                "-i",
            ])
            .arg(ca_path),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false);

    let verified = run(
        Command::new("certutil").args(["-L", "-d", nssdb_arg.as_str(), "-n", NICKNAME]),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false);

    added && verified
}

fn install_system(ca_path: &Path, details: &mut Vec<String>) -> bool {
    let already_current = std::fs::read(SYSTEM_CERT).ok() == std::fs::read(ca_path).ok();
    let bundle_linked = Path::new("/etc/ssl/certs/dingdong.pem").exists();

    if already_current && bundle_linked {
        details.push("系统信任存储已是最新，无需重复写入".to_string());
        return true;
    }

    let installed = if already_current {
        true
    } else {
        run(
            Command::new("pkexec")
                .args(["install", "-m", "644"])
                .arg(ca_path)
                .arg(SYSTEM_CERT),
            details,
        )
        .map(|output| output.status.success())
        .unwrap_or(false)
    };

    if !installed {
        details.push("系统信任存储安装失败（需要 pkexec 授权）".to_string());
        return false;
    }

    run(
        Command::new("pkexec").arg("update-ca-certificates"),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false)
}

fn run(command: &mut Command, details: &mut Vec<String>) -> Result<Output, std::io::Error> {
    let description = format!("{command:?}");
    let output = command.output()?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    details.push(format!(
        "$ {description}\nexit={}\nstdout={stdout}\nstderr={stderr}",
        output.status.code().unwrap_or(-1)
    ));
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn availability_check_ignores_nonzero_exit_status() {
        #[cfg(unix)]
        assert!(binary_available("/bin/sh"));
        assert!(!binary_available("dingdong-missing-test-binary"));
    }
}
