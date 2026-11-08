//! network/settings.rs 的单元测试（拆分以满足 400 行文件上限）。

use super::*;

#[test]
fn defaults_match_burp_screenshot_values() {
    let settings = NetworkSettings::default();
    assert!(settings.connections.platform_auth.enabled);
    assert_eq!(settings.connections.timeouts.connect, 120);
    assert_eq!(settings.connections.timeouts.normal, 120);
    assert_eq!(settings.connections.timeouts.open_ended, 10);
    assert_eq!(settings.connections.timeouts.dns_resolution, 300);
    assert_eq!(settings.connections.timeouts.failed_dns, 60);
    assert!(!settings.http.redirects.javascript_driven);
    assert!(settings.http.redirects.refresh_header);
    assert!(settings.http.redirects.meta_refresh);
    assert!(settings.http.streaming.store_responses);
    assert!(settings.http.streaming.strip_chunked_metadata);
    assert!(!settings.http.http1.use_keep_alive);
    assert!(settings.http.http2.prefer);
    assert!(settings.http.status_100.understand);
    assert!(!settings.http.status_100.remove_expect_header);
    assert!(!settings.tls.verify_upstream_tls);
    assert_eq!(settings.tls.negotiation, TlsNegotiationMode::AllSupported);
    assert_ne!(
        settings.dns.preferred_ip_version,
        IpVersionPreference::PreferIpv4
    );
}

#[test]
fn serializes_camel_case_keys() {
    let json = serde_json::to_string(&NetworkSettings::default()).unwrap();
    assert!(json.contains("\"platformAuth\""));
    assert!(json.contains("\"promptOnFailure\""));
    assert!(json.contains("\"openEnded\""));
    assert!(json.contains("\"dnsOverSocks\""));
    assert!(json.contains("\"verifyUpstreamTls\""));
    assert!(json.contains("\"preferredIpVersion\""));
    assert!(!json.contains("platform_auth"));
}

#[test]
fn enum_variants_use_camel_case_tags() {
    assert_eq!(
        serde_json::to_string(&AuthType::NtlmV2).unwrap(),
        "\"ntlmV2\""
    );
    assert_eq!(
        serde_json::to_string(&ProxyAuthType::NtlmV1).unwrap(),
        "\"ntlmV1\""
    );
    assert_eq!(
        serde_json::to_string(&IpVersionPreference::PreferIpv4).unwrap(),
        "\"preferIpv4\""
    );
    assert_eq!(
        serde_json::to_string(&TlsNegotiationMode::AllSupported).unwrap(),
        "\"allSupported\""
    );
    assert_eq!(
        serde_json::to_string(&ClientCertType::Pkcs12).unwrap(),
        "\"pkcs12\""
    );
}

#[test]
fn unknown_enum_tag_rejected() {
    let result = serde_json::from_str::<AuthType>("\"kerberos\"");
    assert!(result.is_err());
}
