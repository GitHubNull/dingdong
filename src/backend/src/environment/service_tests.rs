use super::*;
use crate::environment::model::{EnvEnvironment, EnvironmentMode};

fn var(name: &str, value: &str) -> EnvVariable {
    EnvVariable {
        name: name.to_string(),
        value: value.to_string(),
        ..EnvVariable::default()
    }
}

fn temp_service(config: &EnvironmentConfig) -> (tempfile::TempDir, Arc<EnvironmentService>) {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("environment.yaml");
    std::fs::write(&path, serde_yaml::to_string(config).unwrap()).unwrap();
    let store = EnvironmentStore::new(&path, None);
    let service = Arc::new(EnvironmentService::new(
        Some(store),
        temp.path().join("environment-script-cache"),
        None,
    ));
    (temp, service)
}

#[tokio::test]
async fn scopes_gate_channels_and_disabled_variables_stay_literal() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(var("token", "abc"));
    config.variables.push(EnvVariable {
        enabled: false,
        ..var("off", "x")
    });
    config.normalize();
    let (_tmp, service) = temp_service(&config);

    assert!(service.prepare(EnvChannel::Intruder).is_none());
    assert!(service.prepare(EnvChannel::Authz).is_none());

    let mut sub = service.prepare(EnvChannel::Repeater).unwrap();
    let mut value = "{{token}}-{{off}}-{{missing}}".to_string();
    let changed = sub.apply_header(&mut value).await;
    assert!(changed);
    assert_eq!(value, "abc-{{off}}-{{missing}}");
}

#[test]
fn scopes_can_be_customized() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(var("token", "abc"));
    config.scopes = EnvScopes {
        history: false,
        repeater: false,
        intruder: true,
        authz: true,
    };
    let (_tmp, service) = temp_service(&config);
    assert!(service.prepare(EnvChannel::History).is_none());
    assert!(service.prepare(EnvChannel::Repeater).is_none());
    assert!(service.prepare(EnvChannel::Intruder).is_some());
    assert!(service.prepare(EnvChannel::Authz).is_some());
}

#[tokio::test]
async fn generated_values_are_cached_per_request_and_fresh_next_request() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "id".to_string(),
        auto_update_type: EnvAutoUpdate::Uuid,
        ..EnvVariable::default()
    });
    config.variables.push(EnvVariable {
        name: "text".to_string(),
        auto_update_type: EnvAutoUpdate::RandomText,
        length: 8,
        ..EnvVariable::default()
    });
    config.variables.push(EnvVariable {
        name: "digits".to_string(),
        auto_update_type: EnvAutoUpdate::RandomNumber,
        length: 4,
        ..EnvVariable::default()
    });
    config.normalize();
    let (_tmp, service) = temp_service(&config);

    let mut first = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{id}}|{{id}}|{{text}}|{{text}}|{{digits}}".to_string();
    assert!(first.apply_header(&mut header).await);
    let parts: Vec<&str> = header.split('|').collect();
    assert_eq!(parts[0], parts[1]);
    assert_eq!(parts[0].len(), 36);
    assert_eq!(parts[2], parts[3]);
    assert_eq!(parts[2].len(), 8);
    assert!(parts[2].chars().all(|ch| ch.is_ascii_lowercase()));
    assert_eq!(parts[4].len(), 4);
    assert!(parts[4].chars().all(|ch| ch.is_ascii_digit()));

    let mut second = service.prepare(EnvChannel::Repeater).unwrap();
    let mut next = "{{id}}".to_string();
    assert!(second.apply_header(&mut next).await);
    assert_ne!(next, parts[0]);
}

#[tokio::test]
async fn timestamp_and_sha1_types_produce_expected_shapes() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "ts".to_string(),
        auto_update_type: EnvAutoUpdate::Timestamp,
        ..EnvVariable::default()
    });
    config.variables.push(EnvVariable {
        name: "sha".to_string(),
        auto_update_type: EnvAutoUpdate::Sha1OfTimestamp,
        ..EnvVariable::default()
    });
    let (_tmp, service) = temp_service(&config);
    let mut sub = service.prepare(EnvChannel::History).unwrap();
    let mut ts = "{{ts}}".to_string();
    assert!(sub.apply_header(&mut ts).await);
    assert_eq!(ts.len(), 13);
    assert!(ts.chars().all(|ch| ch.is_ascii_digit()));
    let mut sha = "{{sha}}".to_string();
    assert!(sub.apply_header(&mut sha).await);
    assert_eq!(sha.len(), 40);
    assert!(sha.chars().all(|ch| ch.is_ascii_hexdigit()));
}

#[tokio::test]
async fn increment_persists_persistent_and_restores_non_persistent() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user.yaml");
    let project_path = temp.path().join("project.yaml");
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        id: "persist".to_string(),
        name: "counter".to_string(),
        auto_update_type: EnvAutoUpdate::IncrementNumber,
        value: "9".to_string(),
        default_value: "0".to_string(),
        persistent: true,
        ..EnvVariable::default()
    });
    config.variables.push(EnvVariable {
        id: "volatile".to_string(),
        name: "volatile_counter".to_string(),
        auto_update_type: EnvAutoUpdate::IncrementNumber,
        value: "98".to_string(),
        persistent: false,
        ..EnvVariable::default()
    });
    config.normalize();
    let yaml = serde_yaml::to_string(&config).unwrap();
    std::fs::write(&user_path, &yaml).unwrap();
    std::fs::write(&project_path, &yaml).unwrap();
    let store = EnvironmentStore::new(&user_path, Some(project_path.clone()));
    let service = Arc::new(EnvironmentService::new(
        Some(store),
        temp.path().join("cache"),
        None,
    ));

    let mut first = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{counter}}|{{volatile_counter}}".to_string();
    assert!(first.apply_header(&mut header).await);
    assert_eq!(header, "10|99");

    let persisted: EnvironmentConfig =
        serde_yaml::from_str(&std::fs::read_to_string(&project_path).unwrap()).unwrap();
    assert_eq!(persisted.variables[0].value, "10");
    assert_eq!(persisted.variables[1].value, "98");
    let memory = service.config();
    assert_eq!(memory.variables[0].value, "10");
    assert_eq!(memory.variables[1].value, "99");

    let mut second = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{counter}}|{{volatile_counter}}".to_string();
    assert!(second.apply_header(&mut header).await);
    assert_eq!(header, "11|100");
    let persisted: EnvironmentConfig =
        serde_yaml::from_str(&std::fs::read_to_string(&project_path).unwrap()).unwrap();
    assert_eq!(persisted.variables[0].value, "11");
    assert_eq!(persisted.variables[1].value, "98");
}

#[tokio::test]
async fn increment_falls_back_to_default_value_when_value_empty() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "counter".to_string(),
        auto_update_type: EnvAutoUpdate::IncrementNumber,
        value: String::new(),
        default_value: "0.9".to_string(),
        ..EnvVariable::default()
    });
    config.normalize();
    let (_tmp, service) = temp_service(&config);
    let mut sub = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{counter}}".to_string();
    assert!(sub.apply_header(&mut header).await);
    assert_eq!(header, "1.9");
}

#[tokio::test]
async fn advanced_mode_uses_active_environment_and_reload_switches() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("environment.yaml");
    let mut config = EnvironmentConfig {
        mode: EnvironmentMode::Advanced,
        ..Default::default()
    };
    config.variables.push(var("simple_only", "simple"));
    config.environments.push(EnvEnvironment {
        id: "env-a".to_string(),
        name: "开发".to_string(),
        variables: vec![var("token", "dev")],
    });
    config.environments.push(EnvEnvironment {
        id: "env-b".to_string(),
        name: "生产".to_string(),
        variables: vec![var("token", "prod")],
    });
    config.active_environment_id = Some("env-a".to_string());
    config.normalize();
    std::fs::write(&path, serde_yaml::to_string(&config).unwrap()).unwrap();
    let store = EnvironmentStore::new(&path, None);
    let service = Arc::new(EnvironmentService::new(
        Some(store),
        temp.path().join("cache"),
        None,
    ));

    let mut sub = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{token}}|{{simple_only}}".to_string();
    assert!(sub.apply_header(&mut header).await);
    assert_eq!(header, "dev|{{simple_only}}");

    config.active_environment_id = Some("env-b".to_string());
    std::fs::write(&path, serde_yaml::to_string(&config).unwrap()).unwrap();
    service.reload();
    let mut sub = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{token}}".to_string();
    assert!(sub.apply_header(&mut header).await);
    assert_eq!(header, "prod");
}

#[tokio::test]
async fn go_script_variable_resolves_and_failure_keeps_marker() {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "scripted".to_string(),
        auto_update_type: EnvAutoUpdate::GoScript,
        script: "func generate(v *EnvVar) (string, error) { return strings.ToUpper(v.Name), nil }"
            .to_string(),
        ..EnvVariable::default()
    });
    config.variables.push(EnvVariable {
        name: "broken".to_string(),
        auto_update_type: EnvAutoUpdate::GoScript,
        script: "func generate(v *EnvVar) (string, error) { return \"\", fmt.Errorf(\"nope\") }"
            .to_string(),
        ..EnvVariable::default()
    });
    config.normalize();
    let (_tmp, service) = temp_service(&config);

    let mut sub = service.prepare(EnvChannel::Repeater).unwrap();
    let mut header = "{{scripted}}|{{broken}}".to_string();
    assert!(sub.apply_header(&mut header).await);
    assert_eq!(header, "SCRIPTED|{{broken}}");

    let output = service
        .test_script(
            "func generate(v *EnvVar) (string, error) { return \"ok\", nil }",
            &var("x", ""),
        )
        .await
        .unwrap();
    assert_eq!(output.value, "ok");
}
