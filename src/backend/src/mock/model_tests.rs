use std::collections::BTreeMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::*;

fn rule(name: &str, match_type: MockMatchType, pattern: &str) -> MockRule {
    MockRule {
        id: String::new(),
        name: name.to_string(),
        enabled: true,
        priority: 0,
        method: String::new(),
        match_type,
        pattern: pattern.to_string(),
        response: MockResponse::default(),
    }
}

#[test]
fn response_serializes_camel_case_fields() {
    let static_value = serde_json::to_value(MockResponse::Static {
        status: 201,
        headers: BTreeMap::new(),
        body_base64: "b2s=".to_string(),
        delay_ms: 250,
    })
    .unwrap();
    assert_eq!(static_value["type"], "static");
    assert_eq!(static_value["delayMs"], 250);
    assert_eq!(static_value["bodyBase64"], "b2s=");
    assert!(static_value.get("delay_ms").is_none());

    let forward_value = serde_json::to_value(MockResponse::Forward {
        host: "127.0.0.1".to_string(),
        port: 8081,
        use_ssl: true,
    })
    .unwrap();
    assert_eq!(forward_value["useSsl"], true);
    assert!(forward_value.get("use_ssl").is_none());
}

#[test]
fn default_config_is_enabled_and_valid() {
    let mut config = MockConfig::default();
    config.normalize();
    config.validate().unwrap();
    assert!(config.enabled);
    assert_eq!(config.version, MOCK_CONFIG_VERSION);
}

#[test]
fn normalize_fills_missing_ids_and_names() {
    let mut config = MockConfig {
        rules: vec![rule("", MockMatchType::Equals, "https://a.test/")],
        ..MockConfig::default()
    };
    config.normalize();
    assert!(!config.rules[0].id.is_empty());
    assert_eq!(config.rules[0].name, "规则 1");
}

#[test]
fn enabled_regex_must_compile() {
    let mut config = MockConfig {
        rules: vec![rule("bad", MockMatchType::Regex, "(")],
        ..MockConfig::default()
    };
    config.normalize();
    assert!(config.validate().unwrap_err().contains("正则无效"));
}

#[test]
fn disabled_rule_skips_match_validation_but_keeps_limits() {
    let mut rule = rule("draft", MockMatchType::Regex, "(");
    rule.enabled = false;
    rule.response = MockResponse::Forward {
        host: String::new(),
        port: 0,
        use_ssl: false,
    };
    let mut config = MockConfig {
        rules: vec![rule],
        ..MockConfig::default()
    };
    config.normalize();
    config.validate().unwrap();

    config.rules[0].response = MockResponse::Script {
        source: "x".repeat(MAX_SCRIPT_BYTES + 1),
        delay_ms: 0,
    };
    assert!(config.validate().unwrap_err().contains("128 KiB"));
}

#[test]
fn static_response_limits_status_delay_and_body() {
    let mut config = MockConfig::default();
    let mut item = rule("s", MockMatchType::Equals, "https://a.test/");
    item.response = MockResponse::Static {
        status: 700,
        headers: BTreeMap::new(),
        body_base64: String::new(),
        delay_ms: 0,
    };
    config.rules = vec![item.clone()];
    assert!(config.validate().unwrap_err().contains("状态码"));

    item.response = MockResponse::Static {
        status: 200,
        headers: BTreeMap::new(),
        body_base64: STANDARD.encode(vec![0_u8; MAX_RESPONSE_BODY_BYTES + 1]),
        delay_ms: 0,
    };
    config.rules = vec![item.clone()];
    assert!(config.validate().unwrap_err().contains("响应正文"));

    item.response = MockResponse::Static {
        status: 200,
        headers: BTreeMap::new(),
        body_base64: String::new(),
        delay_ms: MAX_DELAY_MS + 1,
    };
    config.rules = vec![item];
    assert!(config.validate().unwrap_err().contains("延迟"));
}

#[test]
fn rule_count_and_duplicate_ids_are_rejected() {
    let mut config = MockConfig {
        max_rules: 1,
        rules: vec![
            rule("a", MockMatchType::Equals, "https://a.test/"),
            rule("b", MockMatchType::Equals, "https://b.test/"),
        ],
        ..MockConfig::default()
    };
    config.normalize();
    assert!(config.validate().unwrap_err().contains("超过上限"));

    config.max_rules = 10;
    config.rules[1].id = config.rules[0].id.clone();
    assert!(config.validate().unwrap_err().contains("ID 重复"));
}

#[test]
fn forward_authority_supports_ipv6() {
    assert_eq!(
        forward_authority("example.test", 8080).unwrap(),
        "example.test:8080"
    );
    assert_eq!(forward_authority("[::1]", 8080).unwrap(), "[::1]:8080");
    assert!(forward_authority("", 8080).is_err());
    assert!(forward_authority("a.test/path", 8080).is_err());
}
