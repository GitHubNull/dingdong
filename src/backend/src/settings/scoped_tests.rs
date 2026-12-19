use super::*;

fn defaults() -> Vec<(ScopedKind, Value)> {
    vec![
        (
            ScopedKind::Scope,
            serde_json::to_value(ScopeConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Intercept,
            serde_json::to_value(InterceptConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Traffic,
            serde_json::to_value(TrafficConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Mock,
            serde_json::to_value(MockConfig::default()).unwrap(),
        ),
        (
            ScopedKind::ProxyAuto,
            serde_json::to_value(ProxyAutoConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Session,
            serde_json::to_value(SessionConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Environment,
            serde_json::to_value(EnvironmentConfig::default()).unwrap(),
        ),
        (
            ScopedKind::Pipeline,
            serde_json::to_value(crate::pipeline::PipelineConfig::default()).unwrap(),
        ),
    ]
}

struct Dirs {
    _temp: tempfile::TempDir,
    user: PathBuf,
    project: PathBuf,
}

fn dirs() -> Dirs {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("user");
    let project = temp.path().join("project");
    Dirs {
        _temp: temp,
        user,
        project,
    }
}

#[test]
fn every_kind_round_trips_user_and_project_levels() {
    let dirs = dirs();
    for (kind, value) in defaults() {
        let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
        assert_eq!(load_levels(kind, &paths).user, None);

        let saved_user = save_level(kind, SettingsScope::User, &paths, value.clone(), None)
            .unwrap_or_else(|error| panic!("{kind:?} 用户级保存失败: {error}"));
        assert!(paths.user.exists());
        assert!(!paths.project.exists());

        let levels = load_levels(kind, &paths);
        assert!(
            levels.warnings.is_empty(),
            "{kind:?}: {:?}",
            levels.warnings
        );
        assert_eq!(levels.user.as_ref(), Some(&saved_user));

        let saved_project = save_level(kind, SettingsScope::Project, &paths, value.clone(), None)
            .unwrap_or_else(|error| panic!("{kind:?} 工程级保存失败: {error}"));
        assert!(paths.project.exists());
        let levels = load_levels(kind, &paths);
        assert_eq!(levels.project.as_ref(), Some(&saved_project));
        assert_eq!(levels.user.as_ref(), Some(&saved_user));

        assert!(clear_project_level(kind, &paths).unwrap());
        assert!(!clear_project_level(kind, &paths).unwrap());
        let levels = load_levels(kind, &paths);
        assert_eq!(levels.project, None);
        assert_eq!(levels.user.as_ref(), Some(&saved_user));
    }
}

#[test]
fn project_writes_mark_dirty_only_for_project_scope() {
    let dirs = dirs();
    let kind = ScopedKind::Traffic;
    let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
    let value = serde_json::to_value(TrafficConfig::default()).unwrap();
    let dirty = Arc::new(ProjectDirty::default());

    save_level(
        kind,
        SettingsScope::User,
        &paths,
        value.clone(),
        Some(&dirty),
    )
    .unwrap();
    assert!(!dirty.is_dirty());
    save_level(kind, SettingsScope::Project, &paths, value, Some(&dirty)).unwrap();
    assert!(dirty.is_dirty());
}

#[test]
fn invalid_config_is_rejected_without_writing() {
    let dirs = dirs();
    let kind = ScopedKind::Traffic;
    let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
    let mut value = serde_json::to_value(TrafficConfig::default()).unwrap();
    value["filter"]["pathInclude"] = serde_json::json!("(");
    assert!(save_level(kind, SettingsScope::User, &paths, value, None).is_err());
    assert!(!paths.user.exists());
}

#[test]
fn high_version_and_corrupt_files_are_ignored_with_warnings() {
    let dirs = dirs();
    let kind = ScopedKind::Scope;
    let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
    fs::create_dir_all(&dirs.user).unwrap();
    fs::write(&paths.user, b"version: 99\n").unwrap();
    fs::create_dir_all(&dirs.project).unwrap();
    fs::write(&paths.project, b"includes: [").unwrap();

    let levels = load_levels(kind, &paths);
    assert_eq!(levels.user, None);
    assert_eq!(levels.project, None);
    assert_eq!(levels.warnings.len(), 2);
}

#[test]
fn pipeline_save_rejects_multi_enabled_same_hook_and_load_migrates() {
    let dirs = dirs();
    let kind = ScopedKind::Pipeline;
    let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
    let conflicting = serde_json::json!({
        "version": 2,
        "enabled": true,
        "graphs": [
            {"id": "g1", "name": "一", "hook": "preDisplay", "direction": "request", "enabled": true, "nodes": [], "edges": []},
            {"id": "g2", "name": "二", "hook": "preDisplay", "direction": "response", "enabled": true, "nodes": [], "edges": []}
        ],
        "scripts": []
    });
    // 保存路径严格校验：同钩子两张启用图被拒绝。
    let error =
        save_level(kind, SettingsScope::User, &paths, conflicting.clone(), None).unwrap_err();
    assert!(error.contains("只能启用一张图"), "unexpected: {error}");
    assert!(!paths.user.exists());

    // 旧文件加载路径：迁移保留首张启用图并产生提示。
    fs::create_dir_all(&dirs.user).unwrap();
    fs::write(&paths.user, serde_yaml::to_string(&conflicting).unwrap()).unwrap();
    let levels = load_levels(kind, &paths);
    let user = levels.user.expect("迁移后应保留配置");
    assert_eq!(user["graphs"][0]["enabled"], serde_json::json!(true));
    assert_eq!(user["graphs"][1]["enabled"], serde_json::json!(false));
    assert!(levels
        .warnings
        .iter()
        .any(|warning| warning.contains("只能启用一张图")));
}

#[test]
fn save_normalizes_missing_version_and_ids() {
    let dirs = dirs();
    let kind = ScopedKind::Mock;
    let paths = ScopedPaths::new(&dirs.user, &dirs.project, kind);
    let mut value = serde_json::to_value(MockConfig::default()).unwrap();
    value.as_object_mut().unwrap().remove("version");
    value["rules"] = serde_json::json!([{
        "name": "  ",
        "pattern": "https://example.test/",
        "response": { "type": "static", "status": 200, "headers": {}, "bodyBase64": "" }
    }]);
    let saved = save_level(kind, SettingsScope::User, &paths, value, None).unwrap();
    assert_eq!(saved["version"], serde_json::json!(MOCK_CONFIG_VERSION));
    assert_eq!(saved["rules"][0]["name"], serde_json::json!("规则 1"));
    assert!(saved["rules"][0]["id"]
        .as_str()
        .is_some_and(|id| !id.is_empty()));
}
