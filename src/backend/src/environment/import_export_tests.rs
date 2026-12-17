use crate::environment::model::{
    EnvAutoUpdate, EnvEnvironment, EnvScopes, EnvVarType, EnvVariable, EnvironmentConfig,
    EnvironmentMode,
};

use super::*;

fn var(name: &str, value: &str) -> EnvVariable {
    EnvVariable {
        name: name.to_string(),
        value: value.to_string(),
        ..EnvVariable::default()
    }
}

fn parse_value(yaml: &str) -> serde_yaml::Value {
    serde_yaml::from_str(yaml).unwrap()
}

fn field<'a>(value: &'a serde_yaml::Value, key: &str) -> &'a serde_yaml::Value {
    &value[key]
}

#[test]
fn export_serializes_simple_config_with_reference_field_names() {
    let mut config = EnvironmentConfig {
        scopes: EnvScopes {
            history: true,
            repeater: false,
            intruder: true,
            authz: false,
        },
        ..Default::default()
    };
    config.variables.push(EnvVariable {
        name: "token".to_string(),
        var_type: EnvVarType::Text,
        auto_update_type: EnvAutoUpdate::Uuid,
        length: 8,
        default_value: "def".to_string(),
        value: "cur".to_string(),
        description: "演示".to_string(),
        persistent: false,
        ..EnvVariable::default()
    });
    config.normalize();

    let yaml = export_yaml(&config).unwrap();
    let value = parse_value(&yaml);
    assert_eq!(field(&value, "version").as_str(), Some("1.0"));
    assert_eq!(field(&value, "mode").as_str(), Some("simple"));
    assert_eq!(field(&value, "scopes")["repeater"].as_bool(), Some(false));
    assert_eq!(field(&value, "scopes")["intruder"].as_bool(), Some(true));
    assert!(value.get("environments").is_none());
    assert!(value.get("active_environment_id").is_none());
    let arg = &field(&value, "args")[0];
    assert_eq!(arg["name"].as_str(), Some("token"));
    assert_eq!(arg["type"].as_str(), Some("TEXT"));
    assert_eq!(arg["auto_update_type"].as_str(), Some("UUID"));
    assert_eq!(arg["length"].as_u64(), Some(8));
    assert_eq!(arg["default_value"].as_str(), Some("def"));
    assert_eq!(arg["value"].as_str(), Some("cur"));
    assert_eq!(arg["persistent"].as_bool(), Some(false));
    assert_eq!(arg["enabled"].as_bool(), Some(true));
    assert_eq!(arg["description"].as_str(), Some("演示"));
}

#[test]
fn export_and_parse_round_trip_advanced_environments() {
    let mut config = EnvironmentConfig {
        mode: EnvironmentMode::Advanced,
        ..Default::default()
    };
    config.environments.push(EnvEnvironment {
        id: "env-a".to_string(),
        name: "开发".to_string(),
        variables: vec![EnvVariable {
            name: "host".to_string(),
            value: "dev.local".to_string(),
            auto_update_type: EnvAutoUpdate::GoScript,
            script: "func generate(v *EnvVar) (string, error) { return \"\", nil }".to_string(),
            ..EnvVariable::default()
        }],
    });
    config.environments.push(EnvEnvironment {
        id: "env-b".to_string(),
        name: "生产".to_string(),
        variables: vec![var("host", "prod.example.com")],
    });
    config.active_environment_id = Some("env-b".to_string());
    config.normalize();

    let yaml = export_yaml(&config).unwrap();
    let imported = parse_yaml(&yaml).unwrap();
    assert!(imported.args.is_empty());
    assert_eq!(imported.environments.len(), 2);
    assert_eq!(imported.environments[0].name, "开发");
    assert_eq!(
        imported.environments[0].variables[0].auto_update_type,
        EnvAutoUpdate::GoScript
    );
    assert!(imported.environments[0].variables[0]
        .script
        .contains("generate"));
    assert_eq!(imported.environments[1].variables[0].name, "host");
    assert_eq!(imported.active_environment_id.as_deref(), Some("env-b"));

    let mut fresh = EnvironmentConfig::default();
    let outcome = merge_import(&mut fresh, imported, None).unwrap();
    assert_eq!(outcome.imported_args, 0);
    assert_eq!(outcome.imported_environments, 2);
    assert_eq!(fresh.environments.len(), 2);
    assert_eq!(fresh.active_environment_id.as_deref(), Some("env-b"));
    fresh.mode = EnvironmentMode::Advanced;
    assert_eq!(fresh.effective_variables()[0].name, "host");
    assert_eq!(fresh.effective_variables()[0].value, "prod.example.com");
}

#[test]
fn parse_reference_plugin_yaml_is_lenient() {
    let yaml = r#"
version: "1.0"
exported_at: "2026-01-01T00:00:00.000Z"
args:
  - id: abc
    name: ts
    type: NUMBER
    auto_update_type: SHA1_OF_TIMESTAMP
    length: "6"
    default_value: 0
    value: 123
    code_path: /tmp/ignored.go
    description: 说明
  - name: scripted
    auto_update_type: go_script
    script: "func generate(v *EnvVar) (string, error) { return \"\", nil }"
    enabled: false
  - name: legacy
    auto_update_type: random_text
"#;
    let imported = parse_yaml(yaml).unwrap();
    assert_eq!(imported.args.len(), 3);
    assert_eq!(imported.args[0].name, "ts");
    assert_eq!(imported.args[0].var_type, EnvVarType::Number);
    assert_eq!(
        imported.args[0].auto_update_type,
        EnvAutoUpdate::Sha1OfTimestamp
    );
    assert_eq!(imported.args[0].length, 6);
    assert_eq!(imported.args[0].default_value, "0");
    assert_eq!(imported.args[0].value, "123");
    assert!(imported.args[0].enabled);
    assert!(imported.args[0].persistent);
    assert_eq!(imported.args[1].auto_update_type, EnvAutoUpdate::GoScript);
    assert!(!imported.args[1].enabled);
    assert_eq!(imported.args[2].auto_update_type, EnvAutoUpdate::RandomText);
    assert_eq!(imported.args[2].length, 16);
    assert!(imported.args[2].enabled);
    assert!(imported.args[2].persistent);
}

#[test]
fn parse_rejects_malformed_input() {
    let error = parse_yaml("mode: [broken").unwrap_err();
    assert!(error.contains("解析环境变量 YAML 失败"));
    let error = parse_yaml("just text").unwrap_err();
    assert!(error.contains("顶层应为映射"));
    let error = parse_yaml("args:\n  - name: ok\n  - type: TEXT\n").unwrap_err();
    assert!(error.contains("缺少变量名"));
    let error = parse_yaml("args: not-a-list").unwrap_err();
    assert!(error.contains("应为列表"));
    let error = parse_yaml("environments:\n  - variables: []\n").unwrap_err();
    assert!(error.contains("缺少名称"));
    let error = parse_yaml("environments: nope").unwrap_err();
    assert!(error.contains("environments 字段应为列表"));
}

#[test]
fn merge_simple_dedupes_by_name_and_assigns_ids() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(var("token", "old"));
    config.normalize();
    let imported = ImportedEnvironment {
        args: vec![var("token", "new"), var("fresh", "1")],
        environments: Vec::new(),
        active_environment_id: None,
    };
    let outcome = merge_import(&mut config, imported, None).unwrap();
    assert_eq!(outcome.imported_args, 1);
    assert_eq!(outcome.skipped_args, 1);
    assert_eq!(config.variables.len(), 2);
    assert_eq!(config.variables[0].value, "old");
    assert_eq!(config.variables[1].name, "fresh");
    assert!(!config.variables[1].id.is_empty());
    assert_ne!(config.variables[0].id, config.variables[1].id);
}

#[test]
fn merge_advanced_targets_active_or_explicit_environment() {
    let mut config = EnvironmentConfig {
        mode: EnvironmentMode::Advanced,
        ..Default::default()
    };
    config.environments.push(EnvEnvironment {
        id: "env-a".to_string(),
        name: "A".to_string(),
        variables: vec![var("existing", "1")],
    });
    config.environments.push(EnvEnvironment {
        id: "env-b".to_string(),
        name: "B".to_string(),
        variables: Vec::new(),
    });
    config.active_environment_id = Some("env-a".to_string());
    config.normalize();

    let imported = ImportedEnvironment {
        args: vec![var("existing", "dup"), var("added", "2")],
        environments: Vec::new(),
        active_environment_id: None,
    };
    let outcome = merge_import(&mut config, imported, None).unwrap();
    assert_eq!(outcome.imported_args, 1);
    assert_eq!(outcome.skipped_args, 1);
    assert!(config.variables.is_empty());
    assert_eq!(config.environments[0].variables.len(), 2);
    assert_eq!(config.environments[0].variables[1].name, "added");
    assert!(config.environments[1].variables.is_empty());

    let imported = ImportedEnvironment {
        args: vec![var("targeted", "3")],
        environments: Vec::new(),
        active_environment_id: None,
    };
    let outcome = merge_import(&mut config, imported, Some("env-b")).unwrap();
    assert_eq!(outcome.imported_args, 1);
    assert_eq!(config.environments[1].variables[0].name, "targeted");
    assert_eq!(config.environments[0].variables.len(), 2);

    let error =
        merge_import(&mut config, ImportedEnvironment::default(), Some("missing")).unwrap_err();
    assert!(error.contains("目标环境不存在"));
}

#[test]
fn merge_advanced_without_environments_creates_default_environment() {
    let mut config = EnvironmentConfig {
        mode: EnvironmentMode::Advanced,
        ..Default::default()
    };
    let imported = ImportedEnvironment {
        args: vec![var("token", "abc")],
        environments: Vec::new(),
        active_environment_id: None,
    };
    let outcome = merge_import(&mut config, imported, None).unwrap();
    assert_eq!(outcome.imported_args, 1);
    assert_eq!(config.environments.len(), 1);
    assert_eq!(config.environments[0].name, "默认环境");
    assert_eq!(config.environments[0].variables[0].name, "token");
    assert_eq!(
        config.active_environment_id.as_deref(),
        Some(config.environments[0].id.as_str())
    );
    assert!(config.variables.is_empty());
}

#[test]
fn merge_environments_skips_duplicate_names_and_remaps_active_id() {
    let mut config = EnvironmentConfig {
        mode: EnvironmentMode::Advanced,
        ..Default::default()
    };
    config.environments.push(EnvEnvironment {
        id: "existing-id".to_string(),
        name: "开发".to_string(),
        variables: vec![var("a", "1")],
    });
    let imported = ImportedEnvironment {
        args: Vec::new(),
        environments: vec![
            EnvEnvironment {
                id: "dup-id".to_string(),
                name: "开发".to_string(),
                variables: vec![var("b", "2")],
            },
            EnvEnvironment {
                id: "existing-id".to_string(),
                name: "生产".to_string(),
                variables: vec![var("c", "3")],
            },
        ],
        active_environment_id: Some("existing-id".to_string()),
    };
    let outcome = merge_import(&mut config, imported, None).unwrap();
    assert_eq!(outcome.imported_environments, 1);
    assert_eq!(outcome.skipped_environments, 1);
    assert_eq!(config.environments.len(), 2);
    let added = &config.environments[1];
    assert_eq!(added.name, "生产");
    assert_ne!(added.id, "existing-id");
    assert!(!added.id.is_empty());
    assert!(!added.variables[0].id.is_empty());
    assert_eq!(
        config.active_environment_id.as_deref(),
        Some(added.id.as_str())
    );
}

#[test]
fn merge_rejects_invalid_variable_name() {
    let mut config = EnvironmentConfig::default();
    let imported = ImportedEnvironment {
        args: vec![var("bad-name", "1")],
        environments: Vec::new(),
        active_environment_id: None,
    };
    assert!(merge_import(&mut config, imported, None).is_err());
}
