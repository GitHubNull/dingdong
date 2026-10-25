use std::path::Path;
use std::process::Command;

use crate::dto::InstallResult;

pub fn install(ca_path: &Path) -> InstallResult {
    let output = Command::new("certutil")
        .args(["-addstore", "-user", "Root"])
        .arg(ca_path)
        .output();

    match output {
        Ok(output) if output.status.success() => InstallResult {
            success: true,
            message: "CA 已安装到当前用户 Root 证书存储；请重启浏览器".to_string(),
            details: String::from_utf8_lossy(&output.stdout).to_string(),
        },
        Ok(output) => InstallResult {
            success: false,
            message: "Windows 证书安装失败，请查看详情".to_string(),
            details: String::from_utf8_lossy(&output.stderr).to_string(),
        },
        Err(error) => InstallResult {
            success: false,
            message: "无法调用 certutil".to_string(),
            details: error.to_string(),
        },
    }
}
