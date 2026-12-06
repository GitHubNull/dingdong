//! YAML 导入导出单元测试：参考格式往返 + 合并去重键。

use super::*;

fn sample_rule() -> JudgmentRule {
    JudgmentRule {
        id: 0,
        name: "状态码异常检测".to_string(),
        enabled: true,
        active: true,
        persistent: true,
        success_color: Some("#FF0000".to_string()),
        success_note: "越权".to_string(),
        failure_color: Some("#90EE90".to_string()),
        failure_note: "安全".to_string(),
        remark: "备注".to_string(),
        conditions: vec![
            RuleCondition {
                target: RuleTarget::StatusCode,
                method: RuleMethod::NotEquals,
                expression: "200".to_string(),
                ..Default::default()
            },
            RuleCondition {
                target: RuleTarget::ResponseBody,
                method: RuleMethod::Contains,
                expression: "admin".to_string(),
                operator: ConditionOperator::Or,
                ..Default::default()
            },
        ],
        created_at: String::new(),
    }
}

#[test]
fn rules_yaml_roundtrip_uses_reference_keys() {
    let yaml = export_rules(&[sample_rule()]).unwrap();
    assert!(yaml.contains("version: '2'") || yaml.contains("version: \"2\""));
    assert!(yaml.contains("judgment_rule_groups:"));
    assert!(yaml.contains("STATUS_CODE"));
    assert!(yaml.contains("NOT_EQUALS"));
    assert!(yaml.contains("is_active: true"));
    let parsed = parse_rules(&yaml).unwrap();
    assert_eq!(parsed.len(), 1);
    let rule = &parsed[0];
    assert_eq!(rule.name, "状态码异常检测");
    assert!(rule.active);
    assert!(rule.persistent);
    assert_eq!(rule.conditions.len(), 2);
    assert_eq!(rule.conditions[0].target, RuleTarget::StatusCode);
    assert_eq!(rule.conditions[0].method, RuleMethod::NotEquals);
    assert_eq!(rule.conditions[1].operator, ConditionOperator::Or);
}

#[test]
fn rules_import_drops_group_without_conditions() {
    let yaml = "version: \"2\"\njudgment_rule_groups:\n  - name: 空组\n    conditions: []\n";
    assert!(parse_rules(yaml).unwrap().is_empty());
}

#[test]
fn rules_conditions_key_distinguishes_operator() {
    let mut other = sample_rule();
    other.conditions[1].operator = ConditionOperator::And;
    assert_ne!(
        rule_conditions_key(&sample_rule()),
        rule_conditions_key(&other)
    );
}

#[test]
fn dedup_yaml_roundtrip() {
    let configs = vec![DedupConfig {
        strategy: "JSON_BODY_FIELD".to_string(),
        expression: "user_id".to_string(),
        keep_policy: "LAST".to_string(),
        priority: 5,
        enabled: true,
        storage: "global".to_string(),
        ..Default::default()
    }];
    let yaml = export_dedup(&configs).unwrap();
    assert!(yaml.contains("keepPolicy: LAST"));
    assert!(yaml.contains("storageType: GLOBAL"));
    let parsed = parse_dedup(&yaml).unwrap();
    assert_eq!(parsed.len(), 1);
    assert_eq!(parsed[0].strategy, "JSON_BODY_FIELD");
    assert_eq!(parsed[0].keep_policy, "LAST");
    assert_eq!(parsed[0].storage, "global");
    // SESSION 映射为 project
    let session_yaml = yaml.replace("storageType: GLOBAL", "storageType: SESSION");
    assert_eq!(parse_dedup(&session_yaml).unwrap()[0].storage, "project");
}

#[test]
fn api_rules_yaml_roundtrip_and_skip_empty_expression() {
    let rules = vec![
        ApiRule {
            name: "路径提取".to_string(),
            source: "URL_PATH".to_string(),
            method: "REGEX".to_string(),
            expression: r"^/api/(.*)$".to_string(),
            priority: 1,
            ..Default::default()
        },
        ApiRule {
            expression: "  ".to_string(),
            ..Default::default()
        },
    ];
    let yaml = export_api_rules(&rules).unwrap();
    let parsed = parse_api_rules(&yaml).unwrap();
    assert_eq!(parsed.len(), 1);
    assert_eq!(parsed[0].source, "URL_PATH");
    assert_eq!(parsed[0].method, "REGEX");
}

#[test]
fn scope_yaml_roundtrip_and_skip_empty_pattern() {
    let entries = vec![
        AuthzScopeEntry {
            id: 0,
            name: "后台".to_string(),
            url_pattern: "https://example.com/admin/*".to_string(),
            enabled: true,
            description: "管理后台".to_string(),
            created_at: String::new(),
        },
        AuthzScopeEntry {
            id: 0,
            name: String::new(),
            url_pattern: " ".to_string(),
            enabled: true,
            description: String::new(),
            created_at: String::new(),
        },
    ];
    let yaml = export_scope(&entries).unwrap();
    assert!(yaml.contains("entries:"));
    assert!(yaml.contains("urlPattern:"));
    let parsed = parse_scope(&yaml).unwrap();
    assert_eq!(parsed.len(), 1);
    assert_eq!(parsed[0].name, "后台");
    assert_eq!(parsed[0].url_pattern, "https://example.com/admin/*");
    assert!(parsed[0].enabled);
}
