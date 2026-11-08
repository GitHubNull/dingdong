//! 服务器证书校验器：严格验证（记录已见链）或接受任意证书（Burp 默认）；
//! 两种模式都会把收到的证书链登记到 SeenCertStore 供「服务器 TLS 证书」页查看。

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::client::WebPkiServerVerifier;
use rustls::crypto::{verify_tls12_signature, verify_tls13_signature, CryptoProvider};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, Error, SignatureScheme};
use sha2::{Digest, Sha256};

const MAX_SEEN_CERTS: usize = 500;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeenCertSummary {
    pub id: String,
    pub host: String,
    pub name: String,
    pub issuer: String,
    pub first_seen: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeenCertDetail {
    pub summary: SeenCertSummary,
    pub chain_pems: Vec<String>,
    pub serial: String,
    pub sans: Vec<String>,
    pub valid_from: String,
    pub valid_to: String,
    pub key_algorithm: String,
}

struct SeenCert {
    id: String,
    host: String,
    chain: Vec<Vec<u8>>,
    first_seen: String,
}

/// 最近见到的唯一服务器证书（按叶证书 SHA-256 去重，上限 500 条 FIFO）。
#[derive(Default)]
pub struct SeenCertStore {
    state: Mutex<SeenState>,
}

impl std::fmt::Debug for SeenCertStore {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("SeenCertStore")
            .finish_non_exhaustive()
    }
}

#[derive(Default)]
struct SeenState {
    certs: Vec<SeenCert>,
    index: HashMap<String, usize>,
}

impl SeenCertStore {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn record(&self, host: &str, end_entity: &[u8], intermediates: &[Vec<u8>]) {
        let id = hex_sha256(end_entity);
        tracing::info!(host, id = %id, "recorded server certificate");
        let mut state = self
            .state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if state.index.contains_key(&id) {
            return;
        }
        if state.certs.len() >= MAX_SEEN_CERTS {
            state.certs.remove(0);
            state.index.clear();
            let ids: Vec<String> = state.certs.iter().map(|cert| cert.id.clone()).collect();
            for (position, id) in ids.into_iter().enumerate() {
                state.index.insert(id, position);
            }
        }
        let mut chain = vec![end_entity.to_vec()];
        chain.extend(intermediates.iter().cloned());
        state.certs.push(SeenCert {
            id: id.clone(),
            host: host.to_string(),
            chain,
            first_seen: now_rfc3339(),
        });
        let position = state.certs.len() - 1;
        state.index.insert(id, position);
    }

    pub fn list(&self) -> Vec<SeenCertSummary> {
        let state = self
            .state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut summaries: Vec<SeenCertSummary> = state
            .certs
            .iter()
            .map(|cert| summarize(cert, &cert.chain[0]))
            .collect();
        summaries.sort_by(|left, right| right.first_seen.cmp(&left.first_seen));
        summaries
    }

    pub fn detail(&self, id: &str) -> Option<SeenCertDetail> {
        let chain = {
            let state = self
                .state
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let position = *state.index.get(id)?;
            state.certs[position].chain.clone()
        };
        let end_entity = chain.first()?;
        let summary = {
            let state = self
                .state
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let position = *state.index.get(id)?;
            summarize(&state.certs[position], end_entity)
        };
        let parsed = x509_parser::parse_x509_certificate(end_entity).ok()?.1;
        let sans = parsed
            .subject_alternative_name()
            .ok()
            .flatten()
            .map(|extension| {
                extension
                    .value
                    .general_names
                    .iter()
                    .map(|name| format!("{name:?}"))
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        Some(SeenCertDetail {
            summary,
            chain_pems: chain.iter().map(|der| der_to_pem(der)).collect(),
            serial: parsed.raw_serial_as_string(),
            sans,
            valid_from: parsed.validity().not_before.to_string(),
            valid_to: parsed.validity().not_after.to_string(),
            key_algorithm: parsed.public_key().algorithm.algorithm.to_string(),
        })
    }
}

fn summarize(cert: &SeenCert, end_entity: &[u8]) -> SeenCertSummary {
    let (name, issuer) = match x509_parser::parse_x509_certificate(end_entity) {
        Ok((_, parsed)) => (
            common_name(&parsed.subject().to_string())
                .unwrap_or_else(|| parsed.subject().to_string()),
            common_name(&parsed.issuer().to_string())
                .unwrap_or_else(|| parsed.issuer().to_string()),
        ),
        Err(_) => ("（无法解析）".to_string(), String::new()),
    };
    SeenCertSummary {
        id: cert.id.clone(),
        host: cert.host.clone(),
        name,
        issuer,
        first_seen: cert.first_seen.clone(),
    }
}

fn common_name(dn: &str) -> Option<String> {
    dn.split(',')
        .map(str::trim)
        .find_map(|part| part.strip_prefix("CN=").map(|value| value.to_string()))
}

fn der_to_pem(der: &[u8]) -> String {
    let encoded = STANDARD.encode(der);
    let mut pem = String::from("-----BEGIN CERTIFICATE-----\n");
    for chunk in encoded.as_bytes().chunks(64) {
        pem.push_str(std::str::from_utf8(chunk).unwrap_or_default());
        pem.push('\n');
    }
    pem.push_str("-----END CERTIFICATE-----\n");
    pem
}

fn hex_sha256(der: &[u8]) -> String {
    let digest = Sha256::digest(der);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn now_rfc3339() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    chrono::DateTime::<chrono::Utc>::from_timestamp(seconds as i64, 0)
        .map(|time| time.to_rfc3339_opts(chrono::SecondsFormat::Secs, true))
        .unwrap_or_default()
}

/// 严格验证（webpki）+ 记录服务器证书链。
#[derive(Debug)]
pub struct RecordingVerifier {
    inner: Arc<WebPkiServerVerifier>,
    seen: Arc<SeenCertStore>,
}

impl RecordingVerifier {
    pub fn new(inner: Arc<WebPkiServerVerifier>, seen: Arc<SeenCertStore>) -> Self {
        Self { inner, seen }
    }
}

impl ServerCertVerifier for RecordingVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        ocsp_response: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        let result = self.inner.verify_server_cert(
            end_entity,
            intermediates,
            server_name,
            ocsp_response,
            now,
        );
        record_chain(&self.seen, server_name, end_entity, intermediates);
        result
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.inner.verify_tls12_signature(message, cert, dss)
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.inner.verify_tls13_signature(message, cert, dss)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.inner.supported_verify_schemes()
    }
}

/// 接受任意服务器证书（Verify upstream TLS 关闭时的 Burp 语义），仍记录证书链。
#[derive(Debug)]
pub struct AcceptAnyVerifier {
    provider: Arc<CryptoProvider>,
    seen: Arc<SeenCertStore>,
}

impl AcceptAnyVerifier {
    pub fn new(provider: Arc<CryptoProvider>, seen: Arc<SeenCertStore>) -> Self {
        Self { provider, seen }
    }
}

impl ServerCertVerifier for AcceptAnyVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        record_chain(&self.seen, server_name, end_entity, intermediates);
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls12_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls13_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.provider
            .signature_verification_algorithms
            .supported_schemes()
    }
}

fn record_chain(
    seen: &SeenCertStore,
    server_name: &ServerName<'_>,
    end_entity: &CertificateDer<'_>,
    intermediates: &[CertificateDer<'_>],
) {
    let host = match server_name {
        ServerName::DnsName(name) => name.as_ref().to_string(),
        other => format!("{other:?}"),
    };
    let intermediates: Vec<Vec<u8>> = intermediates.iter().map(|cert| cert.to_vec()).collect();
    seen.record(&host, end_entity, &intermediates);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seen_store_dedupes_and_lists() {
        let store = SeenCertStore::new();
        let cert = vec![1u8, 2, 3];
        store.record("example.com", &cert, &[]);
        store.record("other.example", &cert, &[]);
        assert_eq!(store.list().len(), 1);
        assert_eq!(store.list()[0].host, "example.com");
    }

    #[test]
    fn seen_store_caps_entries() {
        let store = SeenCertStore::new();
        for index in 0..(MAX_SEEN_CERTS + 10) {
            let mut cert = vec![0u8; 4];
            cert[0] = (index % 256) as u8;
            cert[1] = (index / 256) as u8;
            store.record("host", &cert, &[]);
        }
        assert!(store.list().len() <= MAX_SEEN_CERTS);
    }

    #[test]
    fn pem_roundtrip_shape() {
        let pem = der_to_pem(&[0x30, 0x82, 0x01, 0x00]);
        assert!(pem.starts_with("-----BEGIN CERTIFICATE-----\n"));
        assert!(pem.trim_end().ends_with("-----END CERTIFICATE-----"));
    }
}
