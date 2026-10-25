use std::env;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use crate::dto::InstallResult;

const NICKNAME: &str = "Goditing CA";
const SYSTEM_CERT: &str = "/usr/local/share/ca-certificates/goditing.crt";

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
    if run(Command::new("certutil").arg("-H"), details)
        .map(|output| output.status.success())
        .unwrap_or(false)
    {
        return true;
    }

    details.push("未找到 certutil，尝试通过 pkexec 安装 libnss3-tools".to_string());
    let _ = run(
        Command::new("pkexec").args(["apt-get", "install", "-y", "libnss3-tools"]),
        details,
    );

    run(Command::new("certutil").arg("-H"), details)
        .map(|output| output.status.success())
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

    if !nssdb.join("cert9.db").exists() {
        let _ = run(
            Command::new("certutil")
                .arg("-d")
                .arg(format!("sql:{}", nssdb.display()))
                .args(["-N", "--empty-password"]),
            details,
        );
    }

    let _ = run(
        Command::new("certutil")
            .arg("-D")
            .arg("-d")
            .arg(format!("sql:{}", nssdb.display()))
            .args(["-n", NICKNAME]),
        details,
    );

    let added = run(
        Command::new("certutil")
            .arg("-A")
            .arg("-d")
            .arg(format!("sql:{}", nssdb.display()))
            .args(["-t", "C,,", "-n", NICKNAME, "-i"])
            .arg(ca_path),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false);

    let verified = run(
        Command::new("certutil")
            .arg("-L")
            .arg("-d")
            .arg(format!("sql:{}", nssdb.display()))
            .args(["-n", NICKNAME]),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false);

    added && verified
}

fn install_system(ca_path: &Path, details: &mut Vec<String>) -> bool {
    let installed = run(
        Command::new("pkexec")
            .args(["install", "-m", "644"])
            .arg(ca_path)
            .arg(SYSTEM_CERT),
        details,
    )
    .map(|output| output.status.success())
    .unwrap_or(false);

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
