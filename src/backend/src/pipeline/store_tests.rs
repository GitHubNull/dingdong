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

#[test]
fn legacy_multi_enabled_same_hook_migrates_keep_first() {
    let dir = tempfile::tempdir().unwrap();
    let user = dir.path().join("user.yaml");
    std::fs::write(
        &user,
        "version: 1\nenabled: true\ngraphs:\n  - id: g1\n    name: 一\n    hook: preDisplay\n    direction: request\n    enabled: true\n    nodes: []\n    edges: []\n  - id: g2\n    name: 二\n    hook: preDisplay\n    direction: response\n    enabled: true\n    nodes: []\n    edges: []\n  - id: g3\n    name: 三\n    hook: preSend\n    direction: both\n    enabled: true\n    nodes: []\n    edges: []\n",
    )
    .unwrap();
    let store = PipelineStore::new(&user, None);
    let loaded = store.load();
    let warning = loaded.warning.expect("迁移应产生提示");
    assert!(warning.contains("只能启用一张图"), "unexpected: {warning}");
    assert!(warning.contains("二"));
    assert!(loaded.config.graphs[0].enabled);
    assert!(!loaded.config.graphs[1].enabled);
    assert!(loaded.config.graphs[2].enabled);
    assert_eq!(
        loaded
            .config
            .enabled_graph(crate::pipeline::model::HookPoint::PreDisplay)
            .map(|graph| graph.id.as_str()),
        Some("g1")
    );
}
