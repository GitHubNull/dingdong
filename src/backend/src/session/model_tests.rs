use super::*;
use crate::session::builtin::{builtin_default_fields, BUILTIN_COUNT};

fn header_field(name: &str, value: &str) -> SessionField {
    SessionField {
        name: name.to_string(),
        value: value.to_string(),
        location: SessionLocation::Header,
        path: String::new(),
    }
}

fn session(name: &str) -> UserSession {
    UserSession {
        id: String::new(),
        name: name.to_string(),
        description: String::new(),
        group: String::new(),
        enabled: true,
        active: false,
        fields: vec![header_field("Authorization", "Bearer x")],
    }
}

#[test]
fn default_config_contains_builtin_default_fields() {
    let config = SessionConfig::default();
    assert_eq!(config.version, SESSION_CONFIG_VERSION);
    assert!(config.auto_replace);
    assert!(config.modules.repeater && config.modules.intruder);
    assert!(!config.modules.proxy);
    assert_eq!(config.default_fields.len(), BUILTIN_COUNT);
    assert!(config.default_fields.iter().all(|field| field.builtin));
    config.validate().unwrap();
}

#[test]
fn modules_proxy_defaults_to_off_for_legacy_yaml() {
    let legacy: SessionConfig = serde_yaml::from_str("version: 1").unwrap();
    assert!(legacy.modules.repeater && legacy.modules.intruder);
    assert!(!legacy.modules.proxy);
    let enabled: SessionModules =
        serde_yaml::from_str("repeater: true\nintruder: true\nproxy: true").unwrap();
    assert!(enabled.proxy);
}

#[test]
fn normalize_fills_ids_and_names_and_clears_disabled_active() {
    let mut config = SessionConfig {
        sessions: vec![UserSession {
            id: "  ".to_string(),
            name: "  ".to_string(),
            enabled: false,
            active: true,
            fields: vec![SessionField {
                name: " Authorization ".to_string(),
                value: "token".to_string(),
                location: SessionLocation::Header,
                path: "  ".to_string(),
            }],
            ..session("ignored")
        }],
        field_defs: vec![SessionFieldDef {
            id: String::new(),
            field_name: "  ".to_string(),
            position: SessionLocation::BodyJson,
            expression: " data.token ".to_string(),
            remark: String::new(),
            enabled: true,
        }],
        plans: vec![SessionPlan {
            id: String::new(),
            name: String::new(),
            description: String::new(),
            enabled: true,
            domain_patterns: vec!["  example\\.test  ".to_string(), "   ".to_string()],
            field_ids: vec![String::new()],
        }],
        scope: SessionScope {
            mode: SessionScopeMode::Custom,
            custom_prefixes: vec![" https://a.test ".to_string(), "  ".to_string()],
        },
        ..SessionConfig::default()
    };
    let mut config = {
        config.plans[0].field_ids = vec!["dangling".to_string()];
        config
    };
    config.normalize();
    let session = &config.sessions[0];
    assert!(!session.id.is_empty());
    assert_eq!(session.name, "会话 1");
    assert!(!session.active);
    assert_eq!(session.fields[0].name, "Authorization");
    assert_eq!(session.fields[0].path, "");
    assert_eq!(session.fields[0].value, "token");
    assert!(!config.field_defs[0].id.is_empty());
    assert_eq!(config.field_defs[0].field_name, "字段 1");
    assert_eq!(config.field_defs[0].expression, "data.token");
    assert_eq!(config.plans[0].name, "方案 1");
    assert_eq!(config.plans[0].domain_patterns, vec!["example\\.test"]);
    assert_eq!(config.scope.custom_prefixes, vec!["https://a.test"]);
}

#[test]
fn normalize_resets_tampered_builtin_and_keeps_custom_default_fields() {
    let mut config = SessionConfig {
        default_fields: vec![
            DefaultField {
                id: "tampered".to_string(),
                name: "token".to_string(),
                location: SessionLocation::Header,
                expression: "hacked".to_string(),
                builtin: true,
                sort_order: 99,
            },
            DefaultField {
                id: " custom-1 ".to_string(),
                name: " my_session ".to_string(),
                location: SessionLocation::BodyJson,
                expression: " data.sid ".to_string(),
                builtin: false,
                sort_order: 20,
            },
        ],
        ..SessionConfig::default()
    };
    config.normalize();
    assert_eq!(config.default_fields.len(), BUILTIN_COUNT + 1);
    assert_eq!(config.default_fields[0], builtin_default_fields()[0]);
    assert_eq!(config.default_fields[0].expression, "token");
    let custom = config.default_fields.last().unwrap();
    assert_eq!(custom.name, "my_session");
    assert_eq!(custom.expression, "data.sid");
    assert_eq!(custom.id, "custom-1");
    assert!(!custom.builtin);
}

#[test]
fn normalize_fills_empty_custom_default_field_id() {
    let mut config = SessionConfig {
        default_fields: vec![DefaultField {
            id: "  ".to_string(),
            name: "sid".to_string(),
            location: SessionLocation::Header,
            expression: "X-Sid".to_string(),
            builtin: false,
            sort_order: 50,
        }],
        ..SessionConfig::default()
    };
    config.normalize();
    let custom = config.default_fields.last().unwrap();
    assert!(!custom.id.is_empty());
    assert_ne!(custom.id, "  ");
}

#[test]
fn validate_rejects_multiple_active_sessions() {
    let mut config = SessionConfig {
        sessions: vec![session("a"), session("b")],
        ..SessionConfig::default()
    };
    config.sessions[0].active = true;
    config.sessions[1].active = true;
    config.normalize();
    let error = config.validate().unwrap_err();
    assert!(error.contains("只能激活一个会话"), "{error}");
}

#[test]
fn validate_rejects_invalid_plan_regex_and_dangling_field_refs() {
    let mut config = SessionConfig {
        field_defs: vec![SessionFieldDef {
            id: "def-1".to_string(),
            field_name: "token".to_string(),
            position: SessionLocation::Header,
            expression: "token".to_string(),
            remark: String::new(),
            enabled: true,
        }],
        plans: vec![SessionPlan {
            id: "plan-1".to_string(),
            name: "plan".to_string(),
            description: String::new(),
            enabled: true,
            domain_patterns: vec!["(".to_string()],
            field_ids: vec!["def-1".to_string()],
        }],
        ..SessionConfig::default()
    };
    assert!(config.validate().unwrap_err().contains("域名正则无效"));
    config.plans[0].domain_patterns = vec!["example\\.test".to_string()];
    config.plans[0].field_ids = vec!["missing".to_string()];
    assert!(config.validate().unwrap_err().contains("不存在的字段"));
}

#[test]
fn validate_allows_plan_referencing_default_fields() {
    let mut config = SessionConfig {
        plans: vec![SessionPlan {
            id: "plan-1".to_string(),
            name: "plan".to_string(),
            description: String::new(),
            enabled: true,
            domain_patterns: vec!["example\\.test".to_string()],
            field_ids: vec![
                "builtin:header:token".to_string(),
                "custom-default-1".to_string(),
            ],
        }],
        default_fields: {
            let mut fields = builtin_default_fields();
            fields.push(DefaultField {
                id: "custom-default-1".to_string(),
                name: "sid".to_string(),
                location: SessionLocation::Header,
                expression: "X-Sid".to_string(),
                builtin: false,
                sort_order: 99,
            });
            fields
        },
        ..SessionConfig::default()
    };
    config.normalize();
    config.validate().unwrap();
}

#[test]
fn validate_rejects_duplicate_default_field_ids() {
    let mut config = SessionConfig {
        default_fields: vec![
            DefaultField {
                id: "dup".to_string(),
                name: "a".to_string(),
                location: SessionLocation::Header,
                expression: "A".to_string(),
                builtin: false,
                sort_order: 20,
            },
            DefaultField {
                id: "dup".to_string(),
                name: "b".to_string(),
                location: SessionLocation::Header,
                expression: "B".to_string(),
                builtin: false,
                sort_order: 21,
            },
        ],
        ..SessionConfig::default()
    };
    config.normalize();
    assert!(config.validate().unwrap_err().contains("默认字段 ID 重复"));
}

#[test]
fn validate_requires_header_name_or_body_path() {
    let mut config = SessionConfig {
        sessions: vec![session("a")],
        ..SessionConfig::default()
    };
    config.normalize();
    config.sessions[0].fields = vec![header_field("  ", "x")];
    assert!(config
        .validate()
        .unwrap_err()
        .contains("请求头名称不能为空"));

    config.sessions[0].fields = vec![SessionField {
        name: String::new(),
        value: "x".to_string(),
        location: SessionLocation::BodyJson,
        path: "  ".to_string(),
    }];
    assert!(config.validate().unwrap_err().contains("表达式不能为空"));
}

#[test]
fn serde_uses_camel_case_keys_and_round_trips() {
    let mut config = SessionConfig {
        sessions: vec![session("admin")],
        ..SessionConfig::default()
    };
    config.normalize();
    config.sessions[0].active = true;
    let json = serde_json::to_value(&config).unwrap();
    assert!(json.get("autoReplace").is_some());
    assert!(json.get("fieldDefs").is_some());
    assert!(json.get("defaultFields").is_some());
    assert_eq!(json["sessions"][0]["fields"][0]["location"], "header");
    let yaml = serde_yaml::to_value(&json).unwrap();
    let mut loaded: SessionConfig = serde_yaml::from_value(yaml).unwrap();
    loaded.normalize();
    loaded.validate().unwrap();
    assert_eq!(loaded.sessions[0].name, "admin");
    assert!(loaded.sessions[0].active);
}
