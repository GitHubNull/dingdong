use std::fs::File;
use std::io::BufReader;
use std::path::PathBuf;
use std::sync::Arc;

use hyper_rustls::HttpsConnector;
use hyper_util::client::legacy::connect::HttpConnector;
use rustls::crypto::CryptoProvider;
use rustls::{ClientConfig, RootCertStore};
use tracing::info;

pub type UpstreamConnector = HttpsConnector<HttpConnector>;

pub fn connector(provider: CryptoProvider) -> Result<UpstreamConnector, String> {
    let paths: Vec<PathBuf> = std::env::var_os("DINGDONG_UPSTREAM_CA")
        .map(|value| {
            std::env::split_paths(&value)
                .filter(|path| !path.as_os_str().is_empty())
                .collect()
        })
        .unwrap_or_default();
    let roots = root_store_from_paths(&paths)?;
    for path in &paths {
        info!(path = %path.display(), "trusting custom upstream CA bundle");
    }
    let config = ClientConfig::builder_with_provider(Arc::new(provider))
        .with_safe_default_protocol_versions()
        .map_err(|error| format!("failed to build upstream TLS config: {error}"))?
        .with_root_certificates(roots)
        .with_no_client_auth();
    let connector = hyper_rustls::HttpsConnectorBuilder::new()
        .with_tls_config(config)
        .https_or_http()
        .enable_http1()
        .enable_http2()
        .build();
    Ok(connector)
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
}
