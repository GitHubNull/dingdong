use std::fs;
use std::path::{Path, PathBuf};

use rcgen::{
    BasicConstraints, CertificateParams, DistinguishedName, DnType, IsCa, KeyPair, KeyUsagePurpose,
};
use sha2::{Digest, Sha256};
use tracing::info;

use crate::dto::{CertInfo, InstallResult};

#[cfg(target_os = "linux")]
mod install_linux;
#[cfg(target_os = "macos")]
mod install_macos;
#[cfg(target_os = "windows")]
mod install_windows;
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

        match (cert_path.exists(), key_path.exists()) {
            (true, true) => {}
            (false, false) => generate_ca(&cert_path, &key_path)?,
            _ => {
                return Err(format!(
                    "CA files are incomplete in {}; restore ca.crt and ca.key together",
                    cert_dir.display()
                ));
            }
        }

        let ca_pem = fs::read_to_string(&cert_path)
            .map_err(|error| format!("failed to read CA certificate: {error}"))?;
        let key_pem = fs::read_to_string(&key_path)
            .map_err(|error| format!("failed to read CA key: {error}"))?;
        let info = read_info(&cert_path)?;
        info!("loaded root CA {}", info.subject);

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

fn generate_ca(cert_path: &Path, key_path: &Path) -> Result<(), String> {
    let mut params = CertificateParams::default();
    let mut name = DistinguishedName::new();
    name.push(DnType::CommonName, "Dingdong Proxy Root CA");
    name.push(DnType::OrganizationName, "Dingdong Proxy");
    name.push(DnType::CountryName, "US");
    params.distinguished_name = name;
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    params.key_usages = vec![
        KeyUsagePurpose::KeyCertSign,
        KeyUsagePurpose::CrlSign,
        KeyUsagePurpose::DigitalSignature,
    ];

    let key_pair =
        KeyPair::generate().map_err(|error| format!("failed to generate CA key: {error}"))?;
    let certificate = params
        .self_signed(&key_pair)
        .map_err(|error| format!("failed to generate CA certificate: {error}"))?;

    fs::write(cert_path, certificate.pem())
        .map_err(|error| format!("failed to write CA certificate: {error}"))?;
    fs::write(key_path, key_pair.serialize_pem())
        .map_err(|error| format!("failed to write CA key: {error}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(key_path, fs::Permissions::from_mode(0o600))
            .map_err(|error| format!("failed to protect CA key: {error}"))?;
    }

    info!("generated root CA at {}", cert_path.display());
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
    let digest = Sha256::digest(&pem.contents);
    let sha256 = digest
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(":");

    Ok(CertInfo {
        exists: true,
        path: cert_path.display().to_string(),
        subject: certificate.subject().to_string(),
        sha256,
        not_after: date,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_and_reloads_a_ca() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        assert!(manager.cert_path().exists());
        assert!(manager.key_path().exists());
        assert!(manager.info().exists);
        assert!(manager.info().subject.contains("Dingdong"));
        assert_eq!(manager.info().sha256.len(), 95);
        assert!(manager.ca_pem().contains("BEGIN CERTIFICATE"));
        assert!(manager.key_pem().contains("BEGIN PRIVATE KEY"));
        assert!(manager.key_path().exists());

        let reloaded = CertManager::load_or_create(temp.path()).unwrap();
        assert_eq!(manager.info().sha256, reloaded.info().sha256);
    }
}
