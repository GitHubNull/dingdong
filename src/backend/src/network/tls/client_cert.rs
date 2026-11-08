//! 客户端证书加载（PKCS#12 / PEM）与展示元数据。

use std::io::BufReader;

use p12_keystore::{KeyStore, KeyStoreEntry};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};

use crate::network::settings::{ClientCertRule, ClientCertType};

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientCertStatus {
    pub alias: Option<String>,
    pub subject: Option<String>,
    pub issuer: Option<String>,
    pub key_algorithm: Option<String>,
    pub intermediate_cas: usize,
    pub error: Option<String>,
}

impl ClientCertStatus {
    pub fn error(message: String) -> Self {
        Self {
            alias: None,
            subject: None,
            issuer: None,
            key_algorithm: None,
            intermediate_cas: 0,
            error: Some(message),
        }
    }
}

pub struct LoadedClientCert {
    pub cert_chain: Vec<CertificateDer<'static>>,
    pub key: PrivateKeyDer<'static>,
    pub status: ClientCertStatus,
}

/// 解析客户端证书并提取证书链与私钥。
pub fn load_client_cert(rule: &ClientCertRule) -> Result<LoadedClientCert, String> {
    let path = rule.cert_path.trim();
    let bytes = std::fs::read(path).map_err(|error| format!("读取证书文件失败: {error}"))?;
    match rule.cert_type {
        ClientCertType::Pkcs12 => load_pkcs12(&bytes, &rule.password),
        ClientCertType::Pem => load_pem(&bytes),
    }
}

fn load_pkcs12(bytes: &[u8], password: &str) -> Result<LoadedClientCert, String> {
    let keystore = KeyStore::from_pkcs12(bytes, password)
        .map_err(|error| format!("解析 PKCS#12 失败（密码错误？）: {error}"))?;
    for (alias, entry) in keystore.entries() {
        if let KeyStoreEntry::PrivateKeyChain(chain) = entry {
            let certs: Vec<CertificateDer<'static>> = chain
                .chain()
                .iter()
                .map(|cert| CertificateDer::from(cert.as_der().to_vec()))
                .collect();
            let leaf = chain.chain().first();
            return Ok(LoadedClientCert {
                cert_chain: certs,
                key: PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(chain.key().to_vec())),
                status: ClientCertStatus {
                    alias: Some(alias.clone()),
                    subject: leaf.map(|cert| cert.subject().to_string()),
                    issuer: leaf.map(|cert| cert.issuer().to_string()),
                    key_algorithm: Some("PKCS#8".to_string()),
                    intermediate_cas: chain.chain().len().saturating_sub(1),
                    error: None,
                },
            });
        }
    }
    Err("PKCS#12 中未找到带私钥的证书条目".to_string())
}

fn load_pem(bytes: &[u8]) -> Result<LoadedClientCert, String> {
    let mut cert_reader = BufReader::new(bytes);
    let certs: Vec<CertificateDer<'static>> = rustls_pemfile::certs(&mut cert_reader)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("解析 PEM 证书失败: {error}"))?;
    if certs.is_empty() {
        return Err("PEM 文件中未找到证书".to_string());
    }
    let mut reader = BufReader::new(bytes);
    let key = rustls_pemfile::private_key(&mut reader)
        .map_err(|error| format!("解析 PEM 私钥失败: {error}"))?
        .ok_or_else(|| {
            "PEM 文件中未找到私钥（仅支持未加密私钥；加密私钥请使用 PKCS#12）".to_string()
        })?;
    let parsed = x509_parser::parse_x509_certificate(&certs[0])
        .ok()
        .map(|(_, cert)| cert);
    Ok(LoadedClientCert {
        cert_chain: certs.clone(),
        key,
        status: ClientCertStatus {
            alias: None,
            subject: parsed.as_ref().map(|cert| cert.subject().to_string()),
            issuer: parsed.as_ref().map(|cert| cert.issuer().to_string()),
            key_algorithm: parsed
                .as_ref()
                .map(|cert| cert.public_key().algorithm.algorithm.to_string()),
            intermediate_cas: certs.len().saturating_sub(1),
            error: None,
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cert::CertManager;

    #[test]
    fn loads_pem_certificate_and_reports_metadata() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        let path = temp.path().join("client.pem");
        std::fs::write(&path, format!("{}{}", manager.ca_pem(), manager.key_pem())).unwrap();
        let rule = ClientCertRule {
            destination_host: "*.example.com".into(),
            cert_type: ClientCertType::Pem,
            cert_path: path.to_string_lossy().to_string(),
            ..Default::default()
        };
        let loaded = load_client_cert(&rule).unwrap();
        assert!(loaded.status.subject.is_some());
        assert_eq!(loaded.status.intermediate_cas, 0);
        assert!(loaded.status.error.is_none());
    }

    #[test]
    fn rejects_missing_pem_key() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        let path = temp.path().join("cert-only.pem");
        std::fs::write(&path, manager.ca_pem()).unwrap();
        let rule = ClientCertRule {
            destination_host: "example.com".into(),
            cert_type: ClientCertType::Pem,
            cert_path: path.to_string_lossy().to_string(),
            ..Default::default()
        };
        assert!(load_client_cert(&rule).is_err());
    }

    #[test]
    fn rejects_missing_file() {
        let rule = ClientCertRule {
            destination_host: "example.com".into(),
            cert_type: ClientCertType::Pkcs12,
            cert_path: "/no/such/client.p12".into(),
            ..Default::default()
        };
        assert!(load_client_cert(&rule).is_err());
    }
}
