//! TLS 工厂/校验器/客户端证书的本地靶标集成测试。

use std::sync::Arc;

use http::Uri;
use rustls::client::danger::ServerCertVerifier;
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, ServerName};
use rustls::server::danger::{ClientCertVerified, ClientCertVerifier};
use rustls::{DistinguishedName, RootCertStore, ServerConfig, SignatureScheme};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use crate::network::runtime::NetworkRuntime;
use crate::network::settings::{
    ClientCertRule, ClientCertType, NetworkSettings, TlsNegotiationMode,
};
use crate::network::tls::factory::build_client_config_with_roots;
use crate::network::tls::verifier::{AcceptAnyVerifier, SeenCertStore};

fn ring() -> rustls::crypto::CryptoProvider {
    rustls::crypto::ring::default_provider()
}

struct TestCert {
    cert: CertificateDer<'static>,
    key: PrivateKeyDer<'static>,
}

fn self_signed() -> TestCert {
    let params =
        rcgen::CertificateParams::new(vec!["localhost".to_string(), "127.0.0.1".to_string()])
            .unwrap();
    let key_pair = rcgen::KeyPair::generate().unwrap();
    let certificate = params.self_signed(&key_pair).unwrap();
    TestCert {
        cert: CertificateDer::from(certificate.der().to_vec()),
        key: PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(key_pair.serialize_der())),
    }
}

fn server_config(
    cert: &TestCert,
    client_verifier: Option<Arc<dyn ClientCertVerifier>>,
) -> Arc<ServerConfig> {
    let builder = ServerConfig::builder_with_provider(Arc::new(ring()))
        .with_safe_default_protocol_versions()
        .unwrap();
    let config = match client_verifier {
        Some(verifier) => builder
            .with_client_cert_verifier(verifier)
            .with_single_cert(vec![cert.cert.clone()], cert.key.clone_key())
            .unwrap(),
        None => builder
            .with_no_client_auth()
            .with_single_cert(vec![cert.cert.clone()], cert.key.clone_key())
            .unwrap(),
    };
    Arc::new(config)
}

async fn spawn_tls_server(
    config: Arc<ServerConfig>,
    require_client_cert: bool,
) -> (u16, tokio::task::JoinHandle<Option<String>>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let acceptor = tokio_rustls::TlsAcceptor::from(config);
    let task = tokio::spawn(async move {
        let (socket, _) = listener.accept().await.unwrap();
        let mut stream = match acceptor.accept(socket).await {
            Ok(stream) => stream,
            Err(_) if require_client_cert => return Some("client-rejected".to_string()),
            Err(_) => return None,
        };
        let mut sni = stream
            .get_ref()
            .1
            .server_name()
            .map(|name| name.to_string());
        let mut buffer = [0u8; 16];
        if stream.read(&mut buffer).await.unwrap_or(0) > 0 {
            stream.write_all(b"ok").await.ok();
        }
        if sni.is_none() {
            sni = Some(String::new());
        }
        sni
    });
    (port, task)
}

fn runtime_with(mutate: impl FnOnce(&mut NetworkSettings)) -> Arc<NetworkRuntime> {
    let mut settings = NetworkSettings::default();
    settings.dns.overrides = vec![crate::network::settings::DnsOverrideRule {
        hostname: "localhost".into(),
        ip_address: "127.0.0.1".into(),
        ..Default::default()
    }];
    mutate(&mut settings);
    Arc::new(NetworkRuntime::build(&settings).unwrap())
}

async fn dial_local(runtime: &NetworkRuntime, port: u16) -> Result<(), String> {
    let uri: Uri = format!("https://localhost:{port}/").parse().unwrap();
    let mut stream = crate::network::connector::dial(runtime, &uri).await?;
    stream
        .write_all(b"ping")
        .await
        .map_err(|error| error.to_string())?;
    let mut response = [0u8; 2];
    stream
        .read_exact(&mut response)
        .await
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tokio::test]
async fn verify_off_accepts_self_signed_and_records_seen_cert() {
    let cert = self_signed();
    let config = server_config(&cert, None);
    let (port, task) = spawn_tls_server(config, false).await;
    let runtime = runtime_with(|_| {});
    dial_local(&runtime, port).await.unwrap();
    let seen = runtime.tls.seen().list();
    assert_eq!(seen.len(), 1);
    assert_eq!(seen[0].host, "localhost");
    let _ = task.await.unwrap();
}

#[tokio::test]
async fn verify_on_rejects_self_signed() {
    let cert = self_signed();
    let config = server_config(&cert, None);
    let (port, task) = spawn_tls_server(config, false).await;
    let runtime = runtime_with(|settings| settings.tls.verify_upstream_tls = true);
    let result = dial_local(&runtime, port).await;
    assert!(result.is_err());
    // 记录器在失败校验时也会登记证书。
    assert_eq!(runtime.tls.seen().list().len(), 1);
    let _ = task.await.unwrap();
}

#[tokio::test]
async fn verify_on_accepts_cert_from_custom_root() {
    let cert = self_signed();
    let config = server_config(&cert, None);
    let (port, _task) = spawn_tls_server(config, false).await;

    let mut roots = RootCertStore::empty();
    roots.add(cert.cert.clone()).unwrap();
    let seen = Arc::new(SeenCertStore::new());
    let mut settings = NetworkSettings::default();
    settings.tls.verify_upstream_tls = true;
    let config = build_client_config_with_roots(
        &settings.tls,
        settings.http.http2.prefer,
        &seen,
        None,
        Some(Arc::new(roots)),
    )
    .unwrap();
    let connector = tokio_rustls::TlsConnector::from(Arc::new(config));
    let tcp = tokio::net::TcpStream::connect(("127.0.0.1", port))
        .await
        .unwrap();
    let mut stream = connector
        .connect(ServerName::try_from("localhost".to_string()).unwrap(), tcp)
        .await
        .unwrap();
    stream.write_all(b"ping").await.unwrap();
    let mut response = [0u8; 2];
    stream.read_exact(&mut response).await.unwrap();
    assert_eq!(&response, b"ok");
}

#[tokio::test]
async fn custom_tls13_only_fails_against_tls12_server() {
    let cert = self_signed();
    let server = ServerConfig::builder_with_provider(Arc::new(ring()))
        .with_protocol_versions(&[&rustls::version::TLS12])
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(vec![cert.cert.clone()], cert.key.clone_key())
        .unwrap();
    let (port, _task) = spawn_tls_server(Arc::new(server), false).await;
    let runtime = runtime_with(|settings| {
        settings.tls.negotiation = TlsNegotiationMode::Custom;
        settings.tls.custom.enable_tls12 = false;
        settings.tls.custom.enable_tls13 = true;
    });
    assert!(dial_local(&runtime, port).await.is_err());
}

#[derive(Debug)]
struct AcceptAnyClientVerifier {
    provider: rustls::crypto::CryptoProvider,
}

impl ClientCertVerifier for AcceptAnyClientVerifier {
    fn offer_client_auth(&self) -> bool {
        true
    }

    fn client_auth_mandatory(&self) -> bool {
        true
    }

    fn root_hint_subjects(&self) -> &[DistinguishedName] {
        &[]
    }

    fn verify_client_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _now: rustls::pki_types::UnixTime,
    ) -> Result<ClientCertVerified, rustls::Error> {
        Ok(ClientCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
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
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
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

#[tokio::test]
async fn client_certificate_rule_sends_certificate() {
    let cert = self_signed();
    let client = self_signed();
    let verifier = Arc::new(AcceptAnyClientVerifier { provider: ring() });
    let config = server_config(&cert, Some(verifier));
    let (port, task) = spawn_tls_server(config, true).await;

    let temp = tempfile::tempdir().unwrap();
    let client_path = temp.path().join("client.pem");
    let pem = pem_encode(&client.cert);
    std::fs::write(
        &client_path,
        format!("{pem}{}", pem_encode_key(&client.key)),
    )
    .unwrap();
    let runtime = runtime_with(|settings| {
        settings.tls.client_certificates = vec![ClientCertRule {
            destination_host: "localhost".into(),
            cert_type: ClientCertType::Pem,
            cert_path: client_path.to_string_lossy().to_string(),
            ..Default::default()
        }];
    });
    dial_local(&runtime, port).await.unwrap();
    let sni = task.await.unwrap();
    assert_eq!(sni.as_deref(), Some("localhost"));
}

#[tokio::test]
async fn client_certificate_required_without_rule_fails() {
    let cert = self_signed();
    let verifier = Arc::new(AcceptAnyClientVerifier { provider: ring() });
    let config = server_config(&cert, Some(verifier));
    let (port, task) = spawn_tls_server(config, true).await;
    let runtime = runtime_with(|_| {});
    assert!(dial_local(&runtime, port).await.is_err());
    let _ = task.await.unwrap();
}

#[tokio::test]
async fn disable_sni_omits_server_name() {
    let cert = self_signed();
    let config = server_config(&cert, None);
    let (port, task) = spawn_tls_server(config, false).await;
    let runtime = runtime_with(|settings| settings.tls.disable_sni = true);
    dial_local(&runtime, port).await.unwrap();
    let sni = task.await.unwrap();
    assert_eq!(sni.as_deref(), Some(""));
}

fn pem_encode(der: &CertificateDer<'_>) -> String {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let encoded = STANDARD.encode(der.as_ref());
    let mut pem = String::from("-----BEGIN CERTIFICATE-----\n");
    for chunk in encoded.as_bytes().chunks(64) {
        pem.push_str(std::str::from_utf8(chunk).unwrap());
        pem.push('\n');
    }
    pem.push_str("-----END CERTIFICATE-----\n");
    pem
}

fn pem_encode_key(key: &PrivateKeyDer<'_>) -> String {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let encoded = STANDARD.encode(key.secret_der());
    let mut pem = String::from("-----BEGIN PRIVATE KEY-----\n");
    for chunk in encoded.as_bytes().chunks(64) {
        pem.push_str(std::str::from_utf8(chunk).unwrap());
        pem.push('\n');
    }
    pem.push_str("-----END PRIVATE KEY-----\n");
    pem
}

#[test]
fn accept_any_verifier_reports_schemes() {
    let seen = Arc::new(SeenCertStore::new());
    let verifier = AcceptAnyVerifier::new(Arc::new(ring()), seen);
    assert!(!verifier.supported_verify_schemes().is_empty());
}
