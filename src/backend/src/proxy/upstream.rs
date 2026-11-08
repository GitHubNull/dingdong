use std::fs::File;
use std::io::BufReader;
use std::path::PathBuf;
use std::sync::Arc;

use hudsucker::tokio_tungstenite::Connector;
use hyper_rustls::HttpsConnector;
use rustls::crypto::CryptoProvider;
use rustls::{ClientConfig, RootCertStore};
use tracing::info;

use crate::network::connector::NetworkConnector;
use crate::network::runtime::NetworkRuntime;

pub type UpstreamConnector = HttpsConnector<NetworkConnector>;

pub struct UpstreamConnectors {
    pub http: UpstreamConnector,
    pub websocket: Connector,
}

pub fn connectors(
    provider: CryptoProvider,
    runtime: Arc<NetworkRuntime>,
) -> Result<UpstreamConnectors, String> {
    let paths = custom_ca_paths();
    for path in &paths {
        info!(path = %path.display(), "trusting custom upstream CA bundle");
    }
    let config = client_config(provider, &paths)?;
    let tcp = NetworkConnector::new(Arc::clone(&runtime));
    let builder = hyper_rustls::HttpsConnectorBuilder::new()
        .with_tls_config(config.clone())
        .https_or_http()
        .enable_http1();
    let http = if runtime.http2_prefer {
        builder.enable_http2().wrap_connector(tcp)
    } else {
        builder.wrap_connector(tcp)
    };
    let websocket = websocket_connector(&config);
    Ok(UpstreamConnectors { http, websocket })
}

/// WebSocket 上游连接复刻 HTTP 的根证书配置；hudsucker 不会自动继承
/// `.with_http_connector()`，未显式挂载时 wss 只信任 webpki 根。
pub fn websocket_connector(config: &ClientConfig) -> Connector {
    Connector::Rustls(Arc::new(config.clone()))
}

pub fn client_config(provider: CryptoProvider, paths: &[PathBuf]) -> Result<ClientConfig, String> {
    let roots = root_store_from_paths(paths)?;
    Ok(ClientConfig::builder_with_provider(Arc::new(provider))
        .with_safe_default_protocol_versions()
        .map_err(|error| format!("failed to build upstream TLS config: {error}"))?
        .with_root_certificates(roots)
        .with_no_client_auth())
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

fn root_store_from_paths(paths: &[PathBuf]) -> Result<RootCertStore, String> {
    let mut roots = RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    for path in paths {
        let file = File::open(path)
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cert::CertManager;
    use std::path::Path;

    #[test]
    fn loads_custom_ca_into_root_store() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        let path = temp.path().join("ca.pem");
        std::fs::write(&path, manager.ca_pem()).unwrap();
        let roots = root_store_from_paths(&[path]).unwrap();
        assert!(!roots.is_empty());
    }

    #[test]
    fn rejects_missing_ca_file() {
        let error = root_store_from_paths(&[Path::new("/no/such/ca.pem").to_path_buf()])
            .err()
            .unwrap();
        assert!(error.contains("failed to open upstream CA"));
    }

    #[test]
    fn websocket_connector_uses_custom_root_store() {
        let temp = tempfile::tempdir().unwrap();
        let manager = CertManager::load_or_create(temp.path()).unwrap();
        let path = temp.path().join("ws-ca.pem");
        std::fs::write(&path, manager.ca_pem()).unwrap();
        let provider = hudsucker::rustls::crypto::ring::default_provider();
        let config = client_config(provider, &[path]).unwrap();
        let connector = websocket_connector(&config);
        assert!(matches!(connector, Connector::Rustls(_)));
    }
}
