use super::*;

fn variable(name: &str) -> EnvVariable {
    EnvVariable {
        name: name.to_string(),
        ..EnvVariable::default()
    }
}

#[test]
fn normalize_fills_ids_trims_and_reconciles_active_environment() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "  token  ".to_string(),
        length: 0,
        ..EnvVariable::default()
    });
    config.environments.push(EnvEnvironment {
        name: "   ".to_string(),
        ..EnvEnvironment::default()
    });
    config.environments.push(EnvEnvironment {
        id: "env-b".to_string(),
        name: " 生产 ".to_string(),
        variables: vec![EnvVariable {
            name: "host".to_string(),
            description: " note ".to_string(),
            length: 0,
            ..EnvVariable::default()
        }],
    });

    config.normalize();

    assert_eq!(config.variables[0].name, "token");
    assert!(!config.variables[0].id.is_empty());
    assert_eq!(config.variables[0].length, 16);
    assert_eq!(config.environments[0].name, "环境 1");
    assert!(!config.environments[0].id.is_empty());
    assert_eq!(config.environments[1].name, "生产");
    assert_eq!(config.environments[1].variables[0].description, "note");
    assert_eq!(config.environments[1].variables[0].length, 16);
    assert_ne!(
        config.environments[1].variables[0].id,
        config.variables[0].id
    );
    assert_eq!(
        config.active_environment_id.as_deref(),
        Some(config.environments[0].id.as_str())
    );

    config.active_environment_id = Some("missing".to_string());
    config.normalize();
    assert_eq!(
        config.active_environment_id.as_deref(),
        Some(config.environments[0].id.as_str())
    );
    config.validate().unwrap();
}

#[test]
fn effective_variables_follow_mode_and_active_environment() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(variable("simple"));
    let mut env_a = EnvEnvironment {
        id: "a".to_string(),
        name: "A".to_string(),
        variables: vec![variable("from_a")],
    };
    let env_b = EnvEnvironment {
        id: "b".to_string(),
        name: "B".to_string(),
        variables: vec![variable("from_b")],
    };
    env_a.name = "A".to_string();
    config.environments.push(env_a);
    config.environments.push(env_b);
    config.active_environment_id = Some("b".to_string());
    config.normalize();

    assert_eq!(config.effective_variables()[0].name, "simple");
    config.mode = EnvironmentMode::Advanced;
    assert_eq!(config.effective_variables()[0].name, "from_b");
    config.active_environment_id = Some("a".to_string());
    assert_eq!(config.effective_variables()[0].name, "from_a");
    config.validate().unwrap();
}

#[test]
fn validate_rejects_invalid_variable_definitions() {
    assert!(!is_valid_variable_name("1abc"));
    assert!(!is_valid_variable_name("a-b"));
    assert!(is_valid_variable_name("_token_1"));

    let config = EnvironmentConfig {
        variables: vec![variable("ok")],
        ..Default::default()
    };
    config.validate().unwrap();

    let mut bad_name = config.clone();
    bad_name.variables[0].name = "bad-name".to_string();
    assert!(bad_name.validate().is_err());

    let mut duplicate = config.clone();
    duplicate.variables.push(variable("ok"));
    assert!(duplicate.validate().is_err());

    let mut bad_increment = config.clone();
    bad_increment.variables[0].auto_update_type = EnvAutoUpdate::IncrementNumber;
    bad_increment.variables[0].value = "abc".to_string();
    assert!(bad_increment.validate().is_err());

    let mut ok_increment = config.clone();
    ok_increment.variables[0].auto_update_type = EnvAutoUpdate::IncrementNumber;
    ok_increment.variables[0].value = String::new();
    ok_increment.variables[0].default_value = "0.5".to_string();
    ok_increment.validate().unwrap();

    let mut bad_script = config.clone();
    bad_script.variables[0].auto_update_type = EnvAutoUpdate::GoScript;
    assert!(bad_script.validate().is_err());
    bad_script.variables[0].script =
        "func generate(v *EnvVar) (string, error) { return \"\", nil }".to_string();
    bad_script.validate().unwrap();

    let mut bad_length = config.clone();
    bad_length.variables[0].auto_update_type = EnvAutoUpdate::RandomText;
    bad_length.variables[0].length = 0;
    assert!(bad_length.validate().is_err());
    bad_length.variables[0].length = MAX_RANDOM_LENGTH + 1;
    assert!(bad_length.validate().is_err());
    bad_length.variables[0].length = MAX_RANDOM_LENGTH;
    bad_length.validate().unwrap();

    let mut bad_active = config.clone();
    bad_active.active_environment_id = Some("missing".to_string());
    assert!(bad_active.validate().is_err());
}

#[test]
fn validate_rejects_duplicate_ids_across_environments() {
    let mut config = EnvironmentConfig::default();
    let duplicated = EnvVariable {
        id: "same-id".to_string(),
        name: "token".to_string(),
        ..EnvVariable::default()
    };
    config.variables.push(EnvVariable {
        id: "same-id".to_string(),
        name: "first".to_string(),
        ..EnvVariable::default()
    });
    config.environments.push(EnvEnvironment {
        id: "env-1".to_string(),
        name: "环境".to_string(),
        variables: vec![EnvVariable {
            name: duplicated.name,
            ..EnvVariable::default()
        }],
    });
    config.environments[0].variables[0].id = "same-id".to_string();
    assert!(config.validate().is_err());
}

#[test]
fn validate_enforces_environment_limits() {
    let mut config = EnvironmentConfig::default();
    for index in 0..=MAX_ENVIRONMENTS {
        config.environments.push(EnvEnvironment {
            id: format!("env-{index}"),
            name: format!("环境 {index}"),
            variables: Vec::new(),
        });
    }
    let error = config.validate().unwrap_err();
    assert!(error.contains("环境数量"));
}
