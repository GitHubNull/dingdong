use super::super::config::TlsPassthroughEntry;
use super::*;

fn entry(host: &str, port: &str, is_regex: bool, enabled: bool) -> TlsPassthroughEntry {
    TlsPassthroughEntry {
        id: String::new(),
        enabled,
        host: host.to_string(),
        port: port.to_string(),
        is_regex,
    }
}

#[test]
fn exact_host_and_port_match() {
    let matcher = TlsMatcher::compile(&[entry("example.com", "443", false, true)]);
    assert!(matcher.bypass("example.com", 443, true, false));
    assert!(!matcher.bypass("example.com", 8443, true, false));
    assert!(!matcher.bypass("other.com", 443, true, false));
}

#[test]
fn host_match_is_case_insensitive() {
    let matcher = TlsMatcher::compile(&[entry("Example.COM", "", false, true)]);
    assert!(matcher.bypass("example.com", 443, true, false));
}

#[test]
fn empty_port_matches_any_port() {
    let matcher = TlsMatcher::compile(&[entry("example.com", "", false, true)]);
    assert!(matcher.bypass("example.com", 443, true, false));
    assert!(matcher.bypass("example.com", 8443, true, false));
}

#[test]
fn regex_host_match() {
    let matcher = TlsMatcher::compile(&[entry(r"^.*\.internal\.lan$", "", true, true)]);
    assert!(matcher.bypass("app.internal.lan", 443, true, false));
    assert!(!matcher.bypass("app.lan", 443, true, false));
}

#[test]
fn cidr_range_match() {
    let matcher = TlsMatcher::compile(&[entry("192.168.0.0/24", "443", false, true)]);
    assert!(matcher.bypass("192.168.0.5", 443, true, false));
    assert!(!matcher.bypass("192.168.1.5", 443, true, false));
    assert!(!matcher.bypass("192.168.0.5", 80, true, false));
}

#[test]
fn plain_ip_match() {
    let matcher = TlsMatcher::compile(&[entry("10.0.0.8", "", false, true)]);
    assert!(matcher.bypass("10.0.0.8", 443, true, false));
    assert!(!matcher.bypass("10.0.0.9", 443, true, false));
}

#[test]
fn disabled_entry_is_ignored() {
    let matcher = TlsMatcher::compile(&[entry("example.com", "", false, false)]);
    assert!(!matcher.bypass("example.com", 443, true, false));
}

#[test]
fn scope_gating_for_bypass() {
    let matcher = TlsMatcher::compile(&[entry("example.com", "", false, true)]);
    // Scope 内：直通条目始终生效，与开关无关。
    assert!(matcher.bypass("example.com", 443, true, true));
    assert!(matcher.bypass("example.com", 443, true, false));
    // Scope 外：仅当开启 apply_to_out_of_scope 才生效。
    assert!(matcher.bypass("example.com", 443, false, true));
    assert!(!matcher.bypass("example.com", 443, false, false));
}

#[test]
fn empty_matcher_bypasses_nothing() {
    let matcher = TlsMatcher::compile(&[]);
    assert!(!matcher.bypass("example.com", 443, true, false));
}

#[test]
fn invalid_runtime_entry_is_skipped() {
    // 保存时校验拒绝坏正则；运行时防御路径跳过该条
    let mut bad = entry("([invalid", "", true, true);
    bad.is_regex = true;
    let matcher = TlsMatcher::compile(&[bad.clone(), entry("ok.com", "", false, true)]);
    assert!(matcher.bypass("ok.com", 443, true, false));
    assert!(!matcher.bypass("anything", 443, true, false));
}
