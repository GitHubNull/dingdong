//! network/validate.rs 的单元测试（拆分以满足 400 行文件上限）。

use super::*;
use crate::network::settings::*;

fn valid_settings() -> NetworkSettings {
    NetworkSettings::default()
}

#[test]
fn default_settings_pass_validation() {
    assert!(validate_settings(&valid_settings()).is_ok());
}

#[test]
fn rejects_bad_timeouts() {
    let mut settings = valid_settings();
    settings.connections.timeouts.connect = MAX_TIMEOUT_SECONDS + 1;
    assert!(validate_settings(&settings).is_err());
}

#[test]
fn rejects_platform_auth_wildcard_all_and_empty_user() {
    let mut settings = valid_settings();
    settings
        .connections
        .platform_auth
        .rules
        .push(PlatformAuthRule {
            destination_host: "*".into(),
            username: "u".into(),
            ..Default::default()
        });
    assert!(validate_settings(&settings).is_err());

    let mut settings = valid_settings();
    settings
        .connections
        .platform_auth
        .rules
        .push(PlatformAuthRule {
            destination_host: "example.com".into(),
            username: "  ".into(),
            ..Default::default()
        });
    assert!(validate_settings(&settings).is_err());
}

#[test]
fn upstream_rule_requires_port_with_host() {
    let mut settings = valid_settings();
    settings
        .connections
        .upstream_proxies
        .push(UpstreamProxyRule {
            destination_host: "*".into(),
            proxy_host: "127.0.0.1".into(),
            proxy_port: 0,
            ..Default::default()
        });
    assert!(validate_settings(&settings).is_err());

    settings.connections.upstream_proxies[0].proxy_port = 8080;
    assert!(validate_settings(&settings).is_ok());
}

#[test]
fn socks_requires_host_and_port_when_enabled() {
    let mut settings = valid_settings();
    settings.connections.socks.enabled = true;
    assert!(validate_settings(&settings).is_err());
    settings.connections.socks.host = "127.0.0.1".into();
    settings.connections.socks.port = 1080;
    assert!(validate_settings(&settings).is_ok());
    settings
        .connections
        .socks
        .bypass_hosts
        .push("bad host".into());
    assert!(validate_settings(&settings).is_err());
}

#[test]
fn streaming_rules_require_absolute_http_prefix() {
    let mut settings = valid_settings();
    settings.http.streaming.rules.push(StreamingRule {
        prefix: "example.com/stream".into(),
        ..Default::default()
    });
    assert!(validate_settings(&settings).is_err());
    settings.http.streaming.rules[0].prefix = "https://example.com/stream".into();
    assert!(validate_settings(&settings).is_ok());
}

#[test]
fn custom_tls_needs_version_and_consistent_suites() {
    let mut settings = valid_settings();
    settings.tls.negotiation = TlsNegotiationMode::Custom;
    settings.tls.custom.enable_tls12 = false;
    settings.tls.custom.enable_tls13 = false;
    assert!(validate_settings(&settings).is_err());

    settings.tls.custom.enable_tls13 = true;
    settings.tls.custom.cipher_suites = vec!["TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256".into()];
    assert!(validate_settings(&settings).is_err());

    settings.tls.custom.enable_tls12 = true;
    assert!(validate_settings(&settings).is_ok());

    settings.tls.custom.cipher_suites = vec!["TLS_UNKNOWN_SUITE".into()];
    assert!(validate_settings(&settings).is_err());
}

#[test]
fn dns_overrides_reject_wildcard_and_bad_ip() {
    let mut settings = valid_settings();
    settings.dns.overrides.push(DnsOverrideRule {
        hostname: "*.example.com".into(),
        ip_address: "127.0.0.1".into(),
        ..Default::default()
    });
    assert!(validate_settings(&settings).is_err());

    settings.dns.overrides[0].hostname = "example.com".into();
    settings.dns.overrides[0].ip_address = "999.1.1.1".into();
    assert!(validate_settings(&settings).is_err());

    settings.dns.overrides[0].ip_address = "::1".into();
    assert!(validate_settings(&settings).is_ok());
}

#[test]
fn duplicate_dns_overrides_rejected() {
    let mut settings = valid_settings();
    let rule = DnsOverrideRule {
        hostname: "example.com".into(),
        ip_address: "127.0.0.1".into(),
        ..Default::default()
    };
    settings.dns.overrides = vec![rule.clone(), rule];
    assert!(validate_settings(&settings).is_err());
}

#[test]
fn client_cert_rule_requires_pattern_and_path() {
    let mut settings = valid_settings();
    settings.tls.client_certificates.push(ClientCertRule {
        destination_host: "*.internal.corp".into(),
        cert_path: "/tmp/cert.p12".into(),
        ..Default::default()
    });
    assert!(validate_settings(&settings).is_ok());
    settings.tls.client_certificates[0].destination_host = String::new();
    assert!(validate_settings(&settings).is_err());
}
