//! TLS 客户端配置工厂：版本/套件协商、会话恢复、SNI、服务器证书校验与客户端证书。

use std::fs::File;
use std::io::BufReader;
use std::path::PathBuf;
use std::sync::Arc;

use rustls::client::WebPkiServerVerifier;
use rustls::crypto::CryptoProvider;
use rustls::{ClientConfig, RootCertStore, SupportedProtocolVersion};
use tracing::info;

use crate::network::settings::{ClientCertRule, TlsNegotiationMode};
use crate::network::tls::client_cert::{load_client_cert, ClientCertStatus, LoadedClientCert};
use crate::network::tls::verifier::{AcceptAnyVerifier, RecordingVerifier, SeenCertStore};

pub fn ring_provider() -> CryptoProvider {
    rustls::crypto::ring::default_provider()
}

/// 自定义 CA：webpki 根 + DINGDONG_UPSTREAM_CA 追加文件。
pub fn build_root_store() -> Result<RootCertStore, String> {
    let mut roots = RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    for path in custom_ca_paths() {
        info!(path = %path.display(), "trusting custom upstream CA bundle");
        let file = File::open(&path)
            .map_err(|error| format!("failed to open upstream CA {}: {error}", path.display()))?;
        let mut reader = BufReader::new(file);
        let mut added = 0;
        for certificate in rustls_pemfile::certs(&mut reader) {
            let certificate = certificate.map_err(|error| {
                format!("failed to parse upstream CA {}: {error}", path.display())
            })?;
            roots
                .add(certificate)
                .map_err(|error| format!("invalid upstream CA {}: {error}", path.display()))?;
            added += 1;
        }
        if added == 0 {
            return Err(format!(
                "upstream CA {} contains no certificates",
                path.display()
            ));
        }
    }
    Ok(roots)
}

fn custom_ca_paths() -> Vec<PathBuf> {
    std::env::var_os("DINGDONG_UPSTREAM_CA")
        .map(|value| {
            std::env::split_paths(&value)
                .filter(|path| !path.as_os_str().is_empty())
                .collect()
        })
        .unwrap_or_default()
}

const TLS12_ONLY: &[&SupportedProtocolVersion] = &[&rustls::version::TLS12];
const TLS13_ONLY: &[&SupportedProtocolVersion] = &[&rustls::version::TLS13];

fn custom_versions(
    enable_tls12: bool,
    enable_tls13: bool,
) -> &'static [&'static SupportedProtocolVersion] {
    match (enable_tls12, enable_tls13) {
        (true, true) => rustls::ALL_VERSIONS,
        (true, false) => TLS12_ONLY,
        (false, true) => TLS13_ONLY,
        (false, false) => rustls::DEFAULT_VERSIONS,
    }
}

fn suite_name(suite: rustls::CipherSuite) -> Option<&'static str> {
    use rustls::CipherSuite as S;
    Some(match suite {
        S::TLS13_AES_128_GCM_SHA256 => "TLS_AES_128_GCM_SHA256",
        S::TLS13_AES_256_GCM_SHA384 => "TLS_AES_256_GCM_SHA384",
        S::TLS13_CHACHA20_POLY1305_SHA256 => "TLS_CHACHA20_POLY1305_SHA256",
        S::TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256 => "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256",
        S::TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384 => "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
        S::TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256 => {
            "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256"
        }
        S::TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256 => "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
        S::TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384 => "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
        S::TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256 => {
            "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256"
        }
        _ => return None,
    })
}

fn filter_suites(
    base: &CryptoProvider,
    wanted: &[String],
) -> Result<Vec<rustls::SupportedCipherSuite>, String> {
    if wanted.is_empty() {
        return Ok(base.cipher_suites.clone());
    }
    let mut suites = Vec::with_capacity(wanted.len());
    for name in wanted {
        let suite = base
            .cipher_suites
            .iter()
            .find(|suite| suite_name(suite.suite()) == Some(name.as_str()))
            .ok_or_else(|| format!("不支持的加密套件: {name}"))?;
        suites.push(*suite);
    }
    Ok(suites)
}

/// 构造一个 TLS 客户端配置（dry-run 也会调用，任何错误在保存时暴露）。
pub fn build_client_config(
    tls: &crate::network::settings::TlsSection,
    http2_prefer: bool,
    seen: &Arc<SeenCertStore>,
    client_cert: Option<&LoadedClientCert>,
) -> Result<ClientConfig, String> {
    build_client_config_with_roots(tls, http2_prefer, seen, client_cert, None)
}

/// 测试与自定义根注入版本；`roots_override` 为空时使用 webpki + DINGDONG_UPSTREAM_CA。
pub(crate) fn build_client_config_with_roots(
    tls: &crate::network::settings::TlsSection,
    http2_prefer: bool,
    seen: &Arc<SeenCertStore>,
    client_cert: Option<&LoadedClientCert>,
    roots_override: Option<Arc<RootCertStore>>,
) -> Result<ClientConfig, String> {
    let base = ring_provider();
    let (versions, cipher_suites) = match tls.negotiation {
        TlsNegotiationMode::AllSupported => (rustls::ALL_VERSIONS, base.cipher_suites.clone()),
        TlsNegotiationMode::Defaults => (rustls::DEFAULT_VERSIONS, base.cipher_suites.clone()),
        TlsNegotiationMode::Custom => (
            custom_versions(tls.custom.enable_tls12, tls.custom.enable_tls13),
            filter_suites(&base, &tls.custom.cipher_suites)?,
        ),
    };
    let provider = Arc::new(CryptoProvider {
        cipher_suites,
        ..base
    });
    let roots = match roots_override {
        Some(roots) => roots,
        None => Arc::new(build_root_store()?),
    };
    let builder = ClientConfig::builder_with_provider(Arc::clone(&provider))
        .with_protocol_versions(versions)
        .map_err(|error| format!("构建 TLS 协议版本失败: {error}"))?;
    let builder = if tls.verify_upstream_tls {
        let verifier =
            WebPkiServerVerifier::builder_with_provider(Arc::clone(&roots), Arc::clone(&provider))
                .build()
                .map_err(|error| format!("构建 TLS 证书校验器失败: {error}"))?;
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(RecordingVerifier::new(
                verifier,
                Arc::clone(seen),
            )))
    } else {
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(AcceptAnyVerifier::new(
                Arc::clone(&provider),
                Arc::clone(seen),
            )))
    };
    let mut config = match client_cert {
        Some(loaded) => builder
            .with_client_auth_cert(loaded.cert_chain.clone(), loaded.key.clone_key())
            .map_err(|error| format!("加载客户端证书失败: {error}"))?,
        None => builder.with_no_client_auth(),
    };
    config.resumption = if tls.disable_session_resume {
        rustls::client::Resumption::disabled()
    } else {
        rustls::client::Resumption::in_memory_sessions(256)
    };
    config.enable_sni = !tls.disable_sni;
    config.alpn_protocols = if http2_prefer {
        vec![b"h2".to_vec(), b"http/1.1".to_vec()]
    } else {
        vec![b"http/1.1".to_vec()]
    };
    Ok(config)
}

/// 首条启用的客户端证书规则（按主机通配匹配）。
pub fn matching_cert_rule<'a>(
    rules: &'a [ClientCertRule],
    host: &str,
    port: u16,
) -> Option<(usize, &'a ClientCertRule)> {
    rules
        .iter()
        .enumerate()
        .filter(|(_, rule)| rule.enabled)
        .find(|(_, rule)| {
            crate::network::wildcard::HostPattern::parse(&rule.destination_host)
                .map(|pattern| pattern.matches(host, port))
                .unwrap_or(false)
        })
}

pub fn client_cert_status(rule: &ClientCertRule) -> ClientCertStatus {
    match load_client_cert(rule) {
        Ok(loaded) => loaded.status,
        Err(error) => ClientCertStatus::error(error),
    }
}
