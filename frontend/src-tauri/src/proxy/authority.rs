use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex};

use http::uri::Authority;
use hudsucker::certificate_authority::CertificateAuthority;
use hudsucker::rustls::crypto::CryptoProvider;
use hudsucker::rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use hudsucker::rustls::ServerConfig;
use rcgen::string::Ia5String;
use rcgen::{
    CertificateParams, DistinguishedName, DnType, ExtendedKeyUsagePurpose, Issuer, KeyPair,
    KeyUsagePurpose, SanType,
};
use time::{Duration, OffsetDateTime};

#[derive(Clone)]
pub struct CaAuthority {
    inner: Arc<Inner>,
}

struct Inner {
    issuer: Issuer<'static, KeyPair>,
    ca_der: CertificateDer<'static>,
    provider: Arc<CryptoProvider>,
    cache: Mutex<HashMap<String, Arc<ServerConfig>>>,
}

impl CaAuthority {
    pub fn new(ca_pem: &str, key_pem: &str) -> Result<Self, String> {
        let key_pair = KeyPair::from_pem(key_pem)
            .map_err(|error| format!("failed to parse CA key: {error}"))?;
        let issuer = Issuer::from_ca_cert_pem(ca_pem, key_pair)
            .map_err(|error| format!("failed to parse CA certificate: {error}"))?;
        let (_, pem) = x509_parser::pem::parse_x509_pem(ca_pem.as_bytes())
            .map_err(|error| format!("failed to parse CA PEM: {error}"))?;

        Ok(Self {
            inner: Arc::new(Inner {
                issuer,
                ca_der: CertificateDer::from(pem.contents),
                provider: Arc::new(hudsucker::rustls::crypto::ring::default_provider()),
                cache: Mutex::new(HashMap::new()),
            }),
        })
    }
}

impl CertificateAuthority for CaAuthority {
    fn gen_server_config(
        &self,
        authority: &Authority,
    ) -> impl std::future::Future<Output = Arc<ServerConfig>> + Send {
        let inner = Arc::clone(&self.inner);
        let host = authority.host().to_string();

        async move {
            if let Some(config) = inner.cache.lock().unwrap().get(&host).cloned() {
                return config;
            }

            let config = Arc::new(build_server_config(&inner, &host).unwrap_or_else(|error| {
                panic!("failed to build TLS certificate for {host}: {error}")
            }));
            let mut cache = inner.cache.lock().unwrap();
            if cache.len() >= 512 {
                cache.clear();
            }
            cache.insert(host, Arc::clone(&config));
            config
        }
    }
}

fn build_server_config(inner: &Inner, host: &str) -> Result<ServerConfig, String> {
    let leaf_key = KeyPair::generate().map_err(|error| error.to_string())?;
    let mut params = CertificateParams::default();
    // rcgen 默认有效期 1975→4096 超过 Chrome 398 天上限（ERR_CERT_VALIDITY_TOO_LONG）；
    // 取 now-5min → now+397 天，与主流 CA 签叶口径一致。
    let now = OffsetDateTime::now_utc();
    params.not_before = now - Duration::minutes(5);
    params.not_after = now + Duration::days(397);
    let mut name = DistinguishedName::new();
    name.push(DnType::CommonName, host);
    params.distinguished_name = name;
    params.subject_alt_names = vec![san_for(host)?];
    params.key_usages = vec![KeyUsagePurpose::DigitalSignature];
    params.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
    params.use_authority_key_identifier_extension = true;

    let certificate = params
        .signed_by(&leaf_key, &inner.issuer)
        .map_err(|error| error.to_string())?;
    let certificates = vec![certificate.der().clone(), inner.ca_der.clone()];
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(leaf_key.serialize_der()));

    let mut config = ServerConfig::builder_with_provider(Arc::clone(&inner.provider))
        .with_safe_default_protocol_versions()
        .map_err(|error| error.to_string())?
        .with_no_client_auth()
        .with_single_cert(certificates, key)
        .map_err(|error| error.to_string())?;
    config.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
    Ok(config)
}

fn san_for(host: &str) -> Result<SanType, String> {
    if let Ok(ip) = host.parse::<IpAddr>() {
        return Ok(SanType::IpAddress(ip));
    }
    let value = Ia5String::try_from(host).map_err(|error| error.to_string())?;
    Ok(SanType::DnsName(value))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cert::CertManager;

    #[test]
    fn builds_leaf_signed_by_existing_ca() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        let authority = CaAuthority::new(manager.ca_pem(), manager.key_pem()).unwrap();
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let config = runtime.block_on(async {
            authority
                .gen_server_config(&Authority::from_static("example.com:443"))
                .await
        });
        assert!(!config.alpn_protocols.is_empty());
    }

    #[test]
    fn supports_ip_san() {
        let ip = san_for("127.0.0.1").unwrap();
        assert!(matches!(ip, SanType::IpAddress(_)));
        let domain = san_for("example.com").unwrap();
        assert!(matches!(domain, SanType::DnsName(_)));
    }
}
