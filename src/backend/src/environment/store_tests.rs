use super::*;

use crate::environment::model::EnvVariable;

fn sample_config() -> EnvironmentConfig {
    let mut config = EnvironmentConfig::default();
    config.variables.push(EnvVariable {
        name: "token".to_string(),
        value: "abc".to_string(),
        ..EnvVariable::default()
    });
    config.normalize();
    config
}

fn write_yaml(path: &std::path::Path, config: &EnvironmentConfig) {
    std::fs::write(path, serde_yaml::to_string(config).unwrap()).unwrap();
}

#[test]
fn missing_files_return_default_without_warning() {
    let temp = tempfile::tempdir().unwrap();
    let store = EnvironmentStore::new(
        temp.path().join("user").join("environment.yaml"),
        Some(temp.path().join("project").join("environment.yaml")),
    );
    let loaded = store.load();
    assert_eq!(loaded.config, EnvironmentConfig::default());
    assert!(loaded.warning.is_none());
    assert_eq!(loaded.source, None);
}

#[test]
fn loads_user_level_config() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("environment.yaml");
    write_yaml(&user_path, &sample_config());
    let store = EnvironmentStore::new(&user_path, None);
    let loaded = store.load();
    assert_eq!(loaded.config.variables[0].name, "token");
    assert!(loaded.warning.is_none());
    assert_eq!(loaded.source, Some(EnvironmentSource::User));
}

#[test]
fn project_level_overrides_user_level() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user.yaml");
    let project_path = temp.path().join("project.yaml");
    write_yaml(&user_path, &sample_config());
    let mut project = EnvironmentConfig::default();
    project.variables.push(EnvVariable {
        name: "project_only".to_string(),
        value: "1".to_string(),
        ..EnvVariable::default()
    });
    project.normalize();
    write_yaml(&project_path, &project);

    let store = EnvironmentStore::new(&user_path, Some(project_path));
    let loaded = store.load();
    assert_eq!(loaded.config.variables[0].name, "project_only");
    assert!(loaded.warning.is_none());
    assert_eq!(loaded.source, Some(EnvironmentSource::Project));
}

#[test]
fn invalid_project_falls_back_to_user_with_warning() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user.yaml");
    let project_path = temp.path().join("project.yaml");
    write_yaml(&user_path, &sample_config());
    std::fs::write(&project_path, "version: 99\nmode: simple\n").unwrap();

    let store = EnvironmentStore::new(&user_path, Some(project_path));
    let loaded = store.load();
    assert_eq!(loaded.config.variables[0].name, "token");
    assert_eq!(loaded.source, Some(EnvironmentSource::User));
    assert!(loaded
        .warning
        .unwrap_or_default()
        .contains("工程环境变量配置无效"));
}

#[test]
fn invalid_user_file_falls_back_to_default_with_warning() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("environment.yaml");
    std::fs::write(&user_path, "mode: [broken").unwrap();
    let store = EnvironmentStore::new(&user_path, None);
    let loaded = store.load();
    assert_eq!(loaded.config, EnvironmentConfig::default());
    assert_eq!(loaded.source, None);
    assert!(loaded.warning.is_some());
}

#[test]
fn write_level_updates_selected_file() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("user.yaml");
    let project_path = temp.path().join("project.yaml");
    let store = EnvironmentStore::new(&user_path, Some(project_path.clone()));
    let config = sample_config();

    store.write_level(EnvironmentSource::User, &config).unwrap();
    assert!(user_path.exists());
    assert!(!project_path.exists());

    store
        .write_level(EnvironmentSource::Project, &config)
        .unwrap();
    assert!(project_path.exists());
    let loaded = store.load();
    assert_eq!(loaded.source, Some(EnvironmentSource::Project));
    assert_eq!(loaded.config.variables[0].name, "token");
}

#[test]
fn writing_project_level_without_project_path_fails() {
    let temp = tempfile::tempdir().unwrap();
    let store = EnvironmentStore::new(temp.path().join("user.yaml"), None);
    let error = store
        .write_level(EnvironmentSource::Project, &sample_config())
        .unwrap_err();
    assert!(error.contains("工程"));
}
