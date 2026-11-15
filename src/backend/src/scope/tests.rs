use std::fs;

use super::*;

fn simple(prefix: &str) -> ScopeRule {
    ScopeRule {
        prefix: prefix.to_string(),
        ..ScopeRule::default()
    }
}

fn advanced(host: &str) -> ScopeRule {
    ScopeRule {
        host_or_ip_range: host.to_string(),
        ..ScopeRule::default()
    }
}

fn simple_config(includes: Vec<ScopeRule>, excludes: Vec<ScopeRule>) -> ScopeConfig {
    ScopeConfig {
        includes,
        excludes,
        ..ScopeConfig::default()
    }
}

fn advanced_config(rule: ScopeRule) -> ScopeConfig {
    ScopeConfig {
        advanced_control: true,
        includes: vec![rule],
        ..ScopeConfig::default()
    }
}

#[test]
fn exclude_takes_priority_over_include() {
    let config = simple_config(
        vec![simple("https://example.com/")],
        vec![simple("https://example.com/private")],
    );
    assert!(!is_in_scope(&config, "https://example.com/private/data").unwrap());
    assert!(is_in_scope(&config, "https://example.com/public").unwrap());
}

#[test]
fn websocket_urls_normalize_to_http_schemes() {
    let config = simple_config(vec![simple("http://example.com:18080/")], vec![]);
    assert!(is_in_scope(&config, "ws://example.com:18080/ws").unwrap());
    assert!(!is_in_scope(&config, "ws://example.com:18081/ws").unwrap());
    assert!(!is_in_scope(&config, "ws://other.test:18080/ws").unwrap());

    let tls_config = simple_config(vec![simple("https://example.com/")], vec![]);
    assert!(is_in_scope(&tls_config, "wss://example.com/ws").unwrap());
    assert!(!is_in_scope(&tls_config, "ws://example.com/ws").unwrap());

    // 高级规则只约束声明的字段；host-only 规则不区分 ws/wss。
    let advanced_host = advanced_config(advanced("example\\.com"));
    assert!(is_in_scope(&advanced_host, "wss://example.com/ws").unwrap());
    assert!(is_in_scope(&advanced_host, "ws://example.com/ws").unwrap());
}

#[test]
fn no_enabled_include_means_out_of_scope() {
    let mut disabled = simple("https://example.com/");
    disabled.enabled = false;
    for config in [
        ScopeConfig::default(),
        simple_config(vec![disabled], vec![]),
    ] {
        assert!(!is_in_scope(&config, "https://example.com/").unwrap());
    }
}

#[test]
fn subdomain_matching_respects_dns_boundaries() {
    let mut rule = simple("https://example.com/");
    rule.include_subdomains = true;
    let config = simple_config(vec![rule], vec![]);
    assert!(is_in_scope(&config, "https://example.com/").unwrap());
    assert!(is_in_scope(&config, "https://api.example.com/").unwrap());
    assert!(is_in_scope(&config, "https://deep.api.example.com/").unwrap());
    assert!(!is_in_scope(&config, "https://example.com.evil.test/").unwrap());
    assert!(!is_in_scope(&config, "https://badexample.com/").unwrap());
}

#[test]
fn simple_prefix_uses_scheme_host_and_effective_port() {
    let config = simple_config(vec![simple("https://example.com/")], vec![]);
    assert!(is_in_scope(&config, "https://example.com:443/a").unwrap());
    assert!(!is_in_scope(&config, "https://example.com:444/a").unwrap());
    assert!(!is_in_scope(&config, "http://example.com/a").unwrap());

    let config = simple_config(vec![simple("http://example.com/")], vec![]);
    assert!(is_in_scope(&config, "http://example.com:80/a").unwrap());
    assert!(!is_in_scope(&config, "http://example.com:443/a").unwrap());
}

#[test]
fn simple_prefix_matches_path_prefix_and_ignores_query() {
    let config = simple_config(vec![simple("https://example.com/api")], vec![]);
    assert!(is_in_scope(&config, "https://example.com/api/users?id=1").unwrap());
    assert!(is_in_scope(&config, "https://example.com/api-v2").unwrap());
    assert!(!is_in_scope(&config, "https://example.com/other").unwrap());
}

#[test]
fn advanced_fields_are_full_regular_expression_matches() {
    let rule = ScopeRule {
        protocol: "https?".to_string(),
        host_or_ip_range: r"(.+\.)?example\.com".to_string(),
        port: "443|8443".to_string(),
        file: r"/api/.*".to_string(),
        ..ScopeRule::default()
    };
    let config = advanced_config(rule);
    assert!(is_in_scope(&config, "https://api.example.com/api/users?id=1").unwrap());
    assert!(!is_in_scope(&config, "http://example.com:80/api/users").unwrap());
    assert!(is_in_scope(&config, "https://example.com:8443/api/users").unwrap());
    assert!(!is_in_scope(&config, "https://example.com:1443/api/users").unwrap());
    assert!(!is_in_scope(&config, "https://example.com.evil/api/users").unwrap());
    assert!(!is_in_scope(&config, "https://example.com/other/api/users").unwrap());
}

#[test]
fn advanced_file_never_includes_query() {
    let config = advanced_config(ScopeRule {
        file: r"/search\?q=dog".to_string(),
        ..ScopeRule::default()
    });
    assert!(!is_in_scope(&config, "https://example.com/search?q=dog").unwrap());
}

#[test]
fn invalid_regex_is_an_error_not_a_match() {
    let config = advanced_config(advanced("["));
    assert!(matches!(
        is_in_scope(&config, "https://example.com/"),
        Err(ScopeError::Regex { .. })
    ));
}

#[test]
fn matches_ipv4_literals_and_cidr() {
    let literal = advanced_config(advanced("192.168.1.10"));
    assert!(is_in_scope(&literal, "http://192.168.1.10/").unwrap());
    assert!(!is_in_scope(&literal, "http://192.168.1.11/").unwrap());

    let network = advanced_config(advanced("192.168.0.0/16"));
    assert!(is_in_scope(&network, "http://192.168.20.30/").unwrap());
    assert!(!is_in_scope(&network, "http://192.169.0.1/").unwrap());
}

#[test]
fn matches_ipv6_literals_and_cidr() {
    let literal = advanced_config(advanced("2001:db8::1"));
    assert!(is_in_scope(&literal, "http://[2001:db8::1]/").unwrap());
    assert!(!is_in_scope(&literal, "http://[2001:db8::2]/").unwrap());

    let network = advanced_config(advanced("2001:db8::/32"));
    assert!(is_in_scope(&network, "http://[2001:db8:1::1]/").unwrap());
    assert!(!is_in_scope(&network, "http://[2001:db9::1]/").unwrap());
}

#[test]
fn matches_explicit_ipv4_and_ipv6_ranges() {
    let ipv4 = advanced_config(advanced("10.0.0.10-10.0.0.20"));
    assert!(is_in_scope(&ipv4, "http://10.0.0.15/").unwrap());
    assert!(!is_in_scope(&ipv4, "http://10.0.0.21/").unwrap());

    let ipv6 = advanced_config(advanced("2001:db8::10-2001:db8::20"));
    assert!(is_in_scope(&ipv6, "http://[2001:db8::15]/").unwrap());
    assert!(!is_in_scope(&ipv6, "http://[2001:db8::21]/").unwrap());
}

#[test]
fn domain_ip_match_requires_dns_in_sync_helper() {
    let config = advanced_config(advanced("127.0.0.0/8"));
    assert!(matches!(
        is_in_scope(&config, "http://localhost/"),
        Err(ScopeError::DnsRequired { .. })
    ));
}

#[test]
fn async_evaluator_handles_ip_targets_without_dns() {
    let evaluator = ScopeEvaluator::new();
    let config = advanced_config(advanced("127.0.0.0/8"));
    let result = tokio::runtime::Runtime::new()
        .unwrap()
        .block_on(evaluator.is_in_scope(&config, "http://127.0.0.1/"));
    assert!(result.unwrap());
}

#[test]
fn async_evaluator_resolves_domains_for_ip_rules() {
    tokio::runtime::Runtime::new().unwrap().block_on(async {
        let address = tokio::net::lookup_host(("localhost", 0))
            .await
            .unwrap()
            .next()
            .unwrap()
            .ip();
        let evaluator = ScopeEvaluator::new();
        let config = advanced_config(advanced(&address.to_string()));
        assert!(evaluator
            .is_in_scope(&config, "http://localhost/")
            .await
            .unwrap());
    });
}

#[test]
fn advanced_control_still_applies_the_rule_prefix() {
    let config = advanced_config(ScopeRule {
        prefix: "https://example.com/app".to_string(),
        ..ScopeRule::default()
    });
    assert!(is_in_scope(&config, "https://example.com/app/users").unwrap());
    assert!(!is_in_scope(&config, "https://example.com/other").unwrap());
    assert!(!is_in_scope(&config, "https://other.test/app/users").unwrap());
}

#[test]
fn advanced_fields_refine_prefix_instead_of_replacing_it() {
    let config = advanced_config(ScopeRule {
        prefix: "https://example.com/".to_string(),
        file: r"/api/.*".to_string(),
        ..ScopeRule::default()
    });
    assert!(is_in_scope(&config, "https://example.com/api/users").unwrap());
    assert!(!is_in_scope(&config, "https://example.com/other").unwrap());
    assert!(!is_in_scope(&config, "https://other.test/api/users").unwrap());
}

#[test]
fn advanced_control_prefix_only_exclude_does_not_match_everything() {
    let config = ScopeConfig {
        advanced_control: true,
        includes: vec![simple("https://example.com/")],
        excludes: vec![simple("https://example.com/private")],
        ..ScopeConfig::default()
    };
    assert!(is_in_scope(&config, "https://example.com/public").unwrap());
    assert!(!is_in_scope(&config, "https://example.com/private/data").unwrap());
}

#[test]
fn async_evaluator_applies_prefix_under_advanced_control() {
    let evaluator = ScopeEvaluator::new();
    let config = advanced_config(ScopeRule {
        prefix: "http://127.0.0.1/".to_string(),
        ..ScopeRule::default()
    });
    tokio::runtime::Runtime::new().unwrap().block_on(async {
        assert!(evaluator
            .is_in_scope(&config, "http://127.0.0.1/app")
            .await
            .unwrap());
        assert!(!evaluator
            .is_in_scope(&config, "http://127.0.0.2/app")
            .await
            .unwrap());
    });
}

#[test]
fn advanced_control_validates_non_empty_prefix() {
    let config = advanced_config(ScopeRule {
        prefix: "not a url".to_string(),
        ..ScopeRule::default()
    });
    assert!(config.validate().is_err());
}

#[test]
fn store_round_trips_yaml_and_updates_revision() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("config").join("scope.yaml");
    let store = ScopeStore::load(&path);
    assert_eq!(store.revision(), 0);
    assert_eq!(store.load_warning(), None);

    let config = simple_config(vec![simple("https://example.com/")], vec![]);
    store.replace(config.clone()).unwrap();
    assert_eq!(store.revision(), 1);
    assert_eq!(store.snapshot(), config);
    assert!(!path.with_extension("yaml.tmp").exists());
    let yaml = fs::read_to_string(&path).unwrap();
    assert!(yaml.contains("advancedControl:"));
    assert!(yaml.contains("includeSubdomains:"));
    assert!(yaml.contains("hostOrIpRange:"));

    let reloaded = ScopeStore::load(&path);
    assert_eq!(reloaded.snapshot(), config);
    assert_eq!(reloaded.revision(), 0);
    assert_eq!(reloaded.load_warning(), None);
}

#[test]
fn corrupted_and_unsupported_configs_fall_back_with_warning() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("scope.yaml");
    fs::write(&path, b"{not-json").unwrap();
    let store = ScopeStore::load(&path);
    assert_eq!(store.snapshot(), ScopeConfig::default());
    assert!(store.load_warning().is_some());

    fs::write(&path, br#"{"version":99,"advancedControl":false}"#).unwrap();
    let store = ScopeStore::load(&path);
    assert_eq!(store.snapshot(), ScopeConfig::default());
    assert!(store
        .load_warning()
        .unwrap()
        .contains("unsupported version"));
}

#[test]
fn project_config_overrides_user_and_falls_back() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("scope.yaml");
    let project_path = temp.path().join("work").join("config").join("scope.yaml");
    fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    fs::create_dir_all(project_path.parent().unwrap()).unwrap();
    let user_config = simple_config(vec![simple("https://user.example/")], vec![]);
    let project_config = simple_config(vec![simple("https://project.example/")], vec![]);
    crate::utils::config_io::write_yaml_atomic(&user_path, &user_config).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_path, &project_config).unwrap();

    let store = ScopeStore::load_layered(&user_path, Some(project_path.clone()), None);
    assert_eq!(
        store.snapshot().includes[0].prefix,
        "https://project.example/"
    );
    assert!(store.load_warning().is_none());

    fs::remove_file(&project_path).unwrap();
    let store = ScopeStore::load_layered(&user_path, Some(project_path.clone()), None);
    assert_eq!(store.snapshot().includes[0].prefix, "https://user.example/");

    fs::write(&project_path, b"version: [").unwrap();
    let store = ScopeStore::load_layered(&user_path, Some(project_path.clone()), None);
    assert_eq!(store.snapshot().includes[0].prefix, "https://user.example/");
    assert!(store.load_warning().is_some());

    let replacement = simple_config(vec![simple("https://saved.example/")], vec![]);
    store.replace(replacement.clone()).unwrap();
    assert!(project_path.exists());
    let reloaded = ScopeStore::load_layered(&user_path, Some(project_path), None);
    assert_eq!(reloaded.snapshot(), replacement);
}

#[test]
fn switch_project_reloads_project_config_and_falls_back_to_user() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("scope.yaml");
    let project_a = temp.path().join("a").join("scope.yaml");
    let project_b = temp.path().join("b").join("scope.yaml");
    fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    fs::create_dir_all(project_a.parent().unwrap()).unwrap();
    let user = simple_config(vec![simple("https://user.example/")], vec![]);
    let first = simple_config(vec![simple("https://a.example/")], vec![]);
    let second = simple_config(vec![simple("https://b.example/")], vec![]);
    crate::utils::config_io::write_yaml_atomic(&user_path, &user).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_a, &first).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_b, &second).unwrap();

    let store = ScopeStore::load_layered(&user_path, Some(project_a), None);
    assert_eq!(store.snapshot().includes[0].prefix, "https://a.example/");
    assert!(store.switch_project(Some(project_b)).is_none());
    assert_eq!(store.snapshot().includes[0].prefix, "https://b.example/");
    assert_eq!(store.revision(), 1);
    assert!(store.switch_project(None).is_none());
    assert_eq!(store.snapshot().includes[0].prefix, "https://user.example/");
    assert_eq!(store.revision(), 2);
}

#[test]
fn rejected_or_failed_replace_preserves_published_snapshot() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("scope.yaml");
    let store = ScopeStore::load(&path);
    let original = simple_config(vec![simple("https://example.com/")], vec![]);
    store.replace(original.clone()).unwrap();

    let invalid = ScopeConfig {
        advanced_control: true,
        includes: vec![advanced("[")],
        ..ScopeConfig::default()
    };
    assert!(store.replace(invalid).is_err());
    assert_eq!(store.snapshot(), original);
    assert_eq!(store.revision(), 1);

    let directory_path = temp.path().join("directory.json");
    fs::create_dir(&directory_path).unwrap();
    let failing = ScopeStore::load(&directory_path);
    assert!(failing.replace(original).is_err());
    assert_eq!(failing.snapshot(), ScopeConfig::default());
    assert_eq!(failing.revision(), 0);
}
