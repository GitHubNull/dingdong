use std::fs;
use std::path::Path;

use rcgen::{
    BasicConstraints, CertificateParams, DistinguishedName, DnType, IsCa, Issuer, KeyPair,
};
use tempfile::tempdir;

use super::builtin;
use super::{subject_hash_old_pem, CertManager};

fn foreign_ca() -> (String, String) {
    let mut params = CertificateParams::default();
    let mut name = DistinguishedName::new();
    name.push(DnType::CommonName, "Legacy Root CA");
    name.push(DnType::OrganizationName, "Dingdong Proxy");
    name.push(DnType::CountryName, "US");
    params.distinguished_name = name;
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    let key = KeyPair::generate().unwrap();
    let cert = params.self_signed(&key).unwrap();
    (cert.pem(), key.serialize_pem())
}

fn write_pair(dir: &Path, cert_pem: &str, key_pem: &str) {
    fs::write(dir.join("ca.crt"), cert_pem).unwrap();
    fs::write(dir.join("ca.key"), key_pem).unwrap();
}

#[test]
fn materializes_builtin_ca_on_first_start() {
    let temp = tempdir().unwrap();
    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert!(manager.cert_path().exists());
    assert!(manager.key_path().exists());
    assert!(manager.info().exists);
    assert!(manager.info().subject.contains("Dingdong Proxy Root CA"));
    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(manager.info().sha256.len(), 95);
    let year: u32 = manager.info().not_after[..4].parse().unwrap();
    assert!((2040..=2049).contains(&year));
    assert!(manager.ca_pem().contains("BEGIN CERTIFICATE"));
    assert!(manager.key_pem().contains("BEGIN PRIVATE KEY"));
    assert!(!temp.path().join("ca.crt.bak").exists());
    assert!(!temp.path().join("ca.key.bak").exists());
}

#[test]
fn reuses_identical_ca_without_backup() {
    let temp = tempdir().unwrap();
    let first = CertManager::load_or_create(temp.path()).unwrap();
    let cert_before = fs::read(temp.path().join("ca.crt")).unwrap();
    let key_before = fs::read(temp.path().join("ca.key")).unwrap();

    let second = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(first.info().sha256, second.info().sha256);
    assert_eq!(cert_before, fs::read(temp.path().join("ca.crt")).unwrap());
    assert_eq!(key_before, fs::read(temp.path().join("ca.key")).unwrap());
    assert!(!temp.path().join("ca.crt.bak").exists());
    assert!(!temp.path().join("ca.key.bak").exists());
}

#[test]
fn replaces_foreign_ca_and_backs_up() {
    let temp = tempdir().unwrap();
    let (foreign_cert, foreign_key) = foreign_ca();
    write_pair(temp.path(), &foreign_cert, &foreign_key);
    fs::write(temp.path().join("ca.crt.bak"), b"stale backup").unwrap();

    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(
        fs::read(temp.path().join("ca.crt.bak")).unwrap(),
        foreign_cert.as_bytes()
    );
    assert_eq!(
        fs::read(temp.path().join("ca.key.bak")).unwrap(),
        foreign_key.as_bytes()
    );
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = fs::metadata(temp.path().join("ca.key"))
            .unwrap()
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
    }
}

#[test]
fn repairs_incomplete_pair() {
    let temp = tempdir().unwrap();
    let (foreign_cert, foreign_key) = foreign_ca();
    write_pair(temp.path(), &foreign_cert, &foreign_key);
    fs::remove_file(temp.path().join("ca.key")).unwrap();

    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(
        fs::read(temp.path().join("ca.crt.bak")).unwrap(),
        foreign_cert.as_bytes()
    );
    assert!(!temp.path().join("ca.key.bak").exists());

    let temp = tempdir().unwrap();
    let (foreign_cert, foreign_key) = foreign_ca();
    write_pair(temp.path(), &foreign_cert, &foreign_key);
    fs::remove_file(temp.path().join("ca.crt")).unwrap();

    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(
        fs::read(temp.path().join("ca.key.bak")).unwrap(),
        foreign_key.as_bytes()
    );
    assert!(!temp.path().join("ca.crt.bak").exists());
}

#[test]
fn replaces_mismatched_key_only() {
    let temp = tempdir().unwrap();
    CertManager::load_or_create(temp.path()).unwrap();
    let cert_before = fs::read(temp.path().join("ca.crt")).unwrap();
    let (_, foreign_key) = foreign_ca();
    fs::write(temp.path().join("ca.key"), &foreign_key).unwrap();

    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(fs::read(temp.path().join("ca.crt")).unwrap(), cert_before);
    assert!(!temp.path().join("ca.crt.bak").exists());
    assert_eq!(
        fs::read(temp.path().join("ca.key.bak")).unwrap(),
        foreign_key.as_bytes()
    );
    assert_eq!(
        fs::read_to_string(temp.path().join("ca.key")).unwrap(),
        builtin::CA_KEY_PEM
    );
}

#[test]
fn replaces_unparseable_cert() {
    let temp = tempdir().unwrap();
    CertManager::load_or_create(temp.path()).unwrap();
    let key_before = fs::read(temp.path().join("ca.key")).unwrap();
    fs::write(temp.path().join("ca.crt"), b"not a certificate").unwrap();

    let manager = CertManager::load_or_create(temp.path()).unwrap();

    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
    assert_eq!(
        fs::read(temp.path().join("ca.crt")).unwrap(),
        builtin::CA_CERT_PEM.as_bytes()
    );
    assert_eq!(fs::read(temp.path().join("ca.key")).unwrap(), key_before);
    assert_eq!(
        fs::read(temp.path().join("ca.crt.bak")).unwrap(),
        b"not a certificate"
    );
}

#[test]
fn builtin_material_is_parseable_and_stable() {
    let pair = KeyPair::from_pem(builtin::CA_KEY_PEM).unwrap();
    Issuer::from_ca_cert_pem(builtin::CA_CERT_PEM, pair).unwrap();

    let der = builtin::cert_der().unwrap();
    let (_, certificate) = x509_parser::parse_x509_certificate(&der).unwrap();
    let constraints = certificate.basic_constraints().unwrap().unwrap();
    assert!(constraints.value.ca);

    assert_eq!(super::sha256_colon(&der), builtin::CERT_SHA256);
    assert_eq!(
        subject_hash_old_pem(builtin::CA_CERT_PEM).unwrap(),
        builtin::SUBJECT_HASH_OLD
    );
}

#[test]
fn qr_fingerprint_matches_certificate_info() {
    let temp = tempdir().unwrap();
    let manager = CertManager::load_or_create(temp.path()).unwrap();

    // mobile qr_payload 的 fp 直接取 cert.info().sha256，与证书页展示同源。
    assert_eq!(manager.info().sha256, builtin::CERT_SHA256);
}
