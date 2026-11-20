use super::*;

#[test]
fn default_config_has_five_disabled_http_rules() {
    let config = ProxyAutoConfig::default();
    assert_eq!(config.version, PROXY_AUTO_VERSION);
    assert_eq!(config.http_rules.len(), 5);
    assert!(config.http_rules.iter().all(|rule| !rule.enabled));
    assert!(config.ws_rules.is_empty());
    assert!(config.tls_passthrough.is_empty());
    assert!(!config.http_only_in_scope);
    assert!(!config.ws_only_in_scope);
    assert!(!config.tls_auto_add_on_failure);
    assert!(!config.tls_apply_to_out_of_scope);
}

#[test]
fn default_rules_cover_burp_presets() {
    let config = ProxyAutoConfig::default();
    let matches = |expr: &str| config.http_rules.iter().any(|r| r.match_expression == expr);
    assert!(matches("^User-Agent:.*$"));
    assert!(matches("^If-Modified-Since:.*$"));
    assert!(matches("^If-None-Match:.*$"));
    assert!(matches("^Referer:.*$"));
    assert!(matches("^Accept-Encoding:.*$"));
}

#[test]
fn validate_accepts_default() {
    assert!(ProxyAutoConfig::default().validate().is_ok());
}

#[test]
fn validate_rejects_bad_regex_with_rule_label() {
    let mut config = ProxyAutoConfig::default();
    config.http_rules[0].match_expression = "([invalid".to_string();
    let error = config.validate().unwrap_err();
    assert!(error.contains("HTTP 规则"), "error: {error}");
    assert!(error.contains("Emulate Android"), "error: {error}");
}

#[test]
fn validate_rejects_empty_param_match() {
    let mut config = ProxyAutoConfig::default();
    config.http_rules[0].item = HttpRuleItem::RequestParamValue;
    config.http_rules[0].match_expression = String::new();
    assert!(config.validate().is_err());
}

#[test]
fn validate_rejects_add_header_without_colon() {
    let mut config = ProxyAutoConfig::default();
    config.http_rules[0].match_expression = String::new();
    config.http_rules[0].replace_expression = "NoColonHere".to_string();
    assert!(config.validate().is_err());
}

#[test]
fn validate_accepts_add_header_with_colon() {
    let mut config = ProxyAutoConfig::default();
    config.http_rules[0].match_expression = String::new();
    config.http_rules[0].replace_expression = "X-Added: yes".to_string();
    assert!(config.validate().is_ok());
}

#[test]
fn validate_rejects_bad_ws_regex() {
    let mut config = ProxyAutoConfig::default();
    config.ws_rules.push(WsMatchReplaceRule {
        id: String::new(),
        enabled: true,
        direction: WsDirection::Both,
        match_expression: "([invalid".to_string(),
        replace_expression: "x".to_string(),
        match_type: MatchReplaceType::Regex,
        comment: String::new(),
    });
    let error = config.validate().unwrap_err();
    assert!(error.contains("WebSocket 规则"), "error: {error}");
}

#[test]
fn validate_rejects_empty_ws_match() {
    let mut config = ProxyAutoConfig::default();
    config.ws_rules.push(WsMatchReplaceRule {
        id: String::new(),
        enabled: true,
        direction: WsDirection::Both,
        match_expression: String::new(),
        replace_expression: "x".to_string(),
        match_type: MatchReplaceType::Literal,
        comment: String::new(),
    });
    assert!(config.validate().is_err());
}

#[test]
fn validate_rejects_bad_tls_port() {
    let mut config = ProxyAutoConfig::default();
    config.tls_passthrough.push(TlsPassthroughEntry {
        id: String::new(),
        enabled: true,
        host: "example.com".to_string(),
        port: "abc".to_string(),
        is_regex: false,
    });
    assert!(config.validate().is_err());
}

#[test]
fn validate_rejects_bad_tls_regex() {
    let mut config = ProxyAutoConfig::default();
    config.tls_passthrough.push(TlsPassthroughEntry {
        id: String::new(),
        enabled: true,
        host: "([invalid".to_string(),
        port: String::new(),
        is_regex: true,
    });
    assert!(config.validate().is_err());
}

#[test]
fn validate_accepts_cidr_and_empty_port() {
    let mut config = ProxyAutoConfig::default();
    config.tls_passthrough.push(TlsPassthroughEntry {
        id: String::new(),
        enabled: true,
        host: "192.168.0.0/24".to_string(),
        port: String::new(),
        is_regex: false,
    });
    assert!(config.validate().is_ok());
}

#[test]
fn validate_rejects_wrong_version() {
    let config = ProxyAutoConfig {
        version: 999,
        ..ProxyAutoConfig::default()
    };
    assert!(config.validate().is_err());
}

#[test]
fn ensure_ids_fills_missing_ids() {
    let mut config = ProxyAutoConfig::default();
    config.ensure_ids();
    assert!(config.http_rules.iter().all(|rule| !rule.id.is_empty()));
}

#[test]
fn http_rule_item_phase_classification() {
    assert!(HttpRuleItem::RequestHeader.is_request_phase());
    assert!(HttpRuleItem::RequestBody.is_request_phase());
    assert!(HttpRuleItem::RequestParamName.is_request_phase());
    assert!(HttpRuleItem::RequestParamValue.is_request_phase());
    assert!(HttpRuleItem::RequestFirstLine.is_request_phase());
    assert!(!HttpRuleItem::ResponseHeader.is_request_phase());
    assert!(!HttpRuleItem::ResponseBody.is_request_phase());
}

#[test]
fn ws_direction_matching() {
    assert!(WsDirection::ClientToServer.matches(true));
    assert!(!WsDirection::ClientToServer.matches(false));
    assert!(WsDirection::ServerToClient.matches(false));
    assert!(!WsDirection::ServerToClient.matches(true));
    assert!(WsDirection::Both.matches(true));
    assert!(WsDirection::Both.matches(false));
}
