use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use tracing::{info, warn};

use crate::dto::{CertInfo, InstallResult};

mod builtin;
#[cfg(target_os = "linux")]
mod install_linux;
#[cfg(target_os = "macos")]
mod install_macos;
#[cfg(target_os = "windows")]
mod install_windows;
#[cfg(test)]
mod tests;

mod subject_hash;

pub use subject_hash::subject_hash_old_pem;

#[allow(dead_code)]
pub struct CertManager {
    cert_path: PathBuf,
    key_path: PathBuf,
    ca_pem: String,
    key_pem: String,
    info: CertInfo,
}

#[allow(dead_code)]
impl CertManager {
    pub fn load_or_create(cert_dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(cert_dir)
            .map_err(|error| format!("failed to create cert directory: {error}"))?;
        let cert_path = cert_dir.join("ca.crt");
        let key_path = cert_dir.join("ca.key");
        materialize_builtin(&cert_path, &key_path)?;

        let ca_pem = fs::read_to_string(&cert_path)
            .map_err(|error| format!("failed to read CA certificate: {error}"))?;
        let key_pem = fs::read_to_string(&key_path)
            .map_err(|error| format!("failed to read CA key: {error}"))?;
        let info = read_info(&cert_path)?;
        info!("loaded builtin root CA {} ({})", info.subject, info.sha256);

        Ok(Self {
            cert_path,
            key_path,
            ca_pem,
            key_pem,
            info,
        })
    }

    pub fn info(&self) -> &CertInfo {
        &self.info
    }

    pub fn ca_pem(&self) -> &str {
        &self.ca_pem
    }

    pub fn key_pem(&self) -> &str {
        &self.key_pem
    }

    pub fn cert_path(&self) -> &Path {
        &self.cert_path
    }

    pub fn key_path(&self) -> &Path {
        &self.key_path
    }

    pub fn install(&self) -> InstallResult {
        #[cfg(target_os = "linux")]
        {
            install_linux::install(&self.cert_path)
        }
        #[cfg(target_os = "macos")]
        {
            install_macos::install(&self.cert_path)
        }
        #[cfg(target_os = "windows")]
        {
            install_windows::install(&self.cert_path)
        }
        #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
        {
            InstallResult {
                success: false,
                message: "当前平台不支持自动安装 CA".to_string(),
                details: String::new(),
            }
        }
    }
}

fn materialize_builtin(cert_path: &Path, key_path: &Path) -> Result<(), String> {
    let cert_ok = fs::read(cert_path)
        .ok()
        .is_some_and(|raw| builtin::is_builtin_cert(&raw));
    let key_ok = fs::read_to_string(key_path)
        .ok()
        .is_some_and(|pem| builtin::key_matches_builtin(&pem));
    if cert_ok && key_ok {
        return Ok(());
    }

    let mut replaced = false;
    if !cert_ok {
        replaced |= backup_existing(cert_path, &cert_path.with_extension("crt.bak"))?;
        write_private(cert_path, builtin::CA_CERT_PEM)?;
    }
    if !key_ok {
        replaced |= backup_existing(key_path, &key_path.with_extension("key.bak"))?;
        write_private(key_path, builtin::CA_KEY_PEM)?;
    }
    if replaced {
        warn!(
            "replaced existing root CA with built-in CA {}; previous files kept as ca.crt.bak/ca.key.bak",
            builtin::CERT_SHA256
        );
    } else {
        info!("materialized built-in root CA {}", builtin::CERT_SHA256);
    }
    Ok(())
}

fn backup_existing(source: &Path, backup: &Path) -> Result<bool, String> {
    if !source.exists() {
        return Ok(false);
    }
    if backup.exists() {
        warn!("overwriting previous CA backup {}", backup.display());
    }
    fs::copy(source, backup).map_err(|error| {
        format!(
            "failed to back up {} to {}: {error}",
            source.display(),
            backup.display()
        )
    })?;
    Ok(true)
}

fn write_private(path: &Path, contents: &str) -> Result<(), String> {
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(path)
        .map_err(|error| format!("failed to write {}: {error}", path.display()))?;
    file.write_all(contents.as_bytes())
        .map_err(|error| format!("failed to write {}: {error}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))
            .map_err(|error| format!("failed to protect {}: {error}", path.display()))?;
    }
    Ok(())
}

fn read_info(cert_path: &Path) -> Result<CertInfo, String> {
    let pem_bytes =
        fs::read(cert_path).map_err(|error| format!("failed to read CA certificate: {error}"))?;
    let (_, pem) = x509_parser::pem::parse_x509_pem(&pem_bytes)
        .map_err(|error| format!("failed to parse CA PEM: {error}"))?;
    let (_, certificate) = x509_parser::parse_x509_certificate(&pem.contents)
        .map_err(|error| format!("failed to parse CA certificate: {error}"))?;

    let not_after = certificate.validity().not_after.to_datetime();
    let date = format!(
        "{:04}-{:02}-{:02}",
        not_after.year(),
        u8::from(not_after.month()),
        not_after.day()
    );

    Ok(CertInfo {
        exists: true,
        path: cert_path.display().to_string(),
        subject: certificate.subject().to_string(),
        sha256: sha256_colon(&pem.contents),
        not_after: date,
    })
}

fn sha256_colon(der: &[u8]) -> String {
    Sha256::digest(der)
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(":")
}
