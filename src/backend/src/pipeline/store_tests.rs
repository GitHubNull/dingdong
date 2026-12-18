use super::super::model::PipelineConfig;
use super::*;

#[test]
fn missing_files_fall_back_to_default() {
    let dir = tempfile::tempdir().unwrap();
    let store = PipelineStore::new(dir.path().join("none.yaml"), None);
    let loaded = store.load();
    assert!(!loaded.config.enabled);
    assert!(loaded.warning.is_none());
}

#[test]
fn project_overrides_user() {
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("user.yaml");
    let project = dir.path().join("project.yaml");
    let user_config = PipelineConfig::default();
    std::fs::write(&user, serde_yaml::to_string(&user_config).unwrap()).unwrap();
    let project_config = PipelineConfig {
        enabled: true,
        ..Default::default()
    };
    std::fs::write(&project, serde_yaml::to_string(&project_config).unwrap()).unwrap();

    let store = PipelineStore::new(&user, Some(project.clone()));
    assert!(store.load().config.enabled);

    let store = PipelineStore::new(&user, None);
    assert!(!store.load().config.enabled);
}

#[test]
fn invalid_project_falls_back_to_user_with_warning() {
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("user.yaml");
    let project = dir.path().join("project.yaml");
    std::fs::write(
        &user,
        serde_yaml::to_string(&PipelineConfig::default()).unwrap(),
    )
    .unwrap();
    std::fs::write(&project, "version: 999999").unwrap();
    let store = PipelineStore::new(&user, Some(project));
    let loaded = store.load();
    assert!(!loaded.config.enabled);
    assert!(loaded.warning.unwrap().contains("工程流水线配置无效"));
}

#[test]
fn invalid_graph_rejected() {
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("user.yaml");
    std::fs::write(
        &user,
        "version: 1\nenabled: true\ngraphs:\n  - id: g1\n    name: x\n    hook: preDisplay\n    nodes:\n      - id: n1\n        kind: goScript\n        params:\n          scriptId: ghost\n",
    )
    .unwrap();
    let store = PipelineStore::new(&user, None);
    let loaded = store.load();
    assert!(!loaded.config.enabled);
    assert!(loaded.warning.is_some());
}
