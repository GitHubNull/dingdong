use super::*;

#[test]
fn project_config_overrides_user_and_falls_back() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("traffic.yaml");
    let project_path = temp.path().join("work").join("config").join("traffic.yaml");
    std::fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();
    let user = TrafficConfig {
        recording: false,
        ..TrafficConfig::default()
    };
    let project = TrafficConfig {
        recording: true,
        ..TrafficConfig::default()
    };
    crate::utils::config_io::write_yaml_atomic(&user_path, &user).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_path, &project).unwrap();

    let service = TrafficService::load_layered(&user_path, Some(project_path.clone()), None);
    assert!(service.config().recording);
    assert!(service.store.load_warning().is_none());

    std::fs::remove_file(&project_path).unwrap();
    let service = TrafficService::load_layered(&user_path, Some(project_path.clone()), None);
    assert!(!service.config().recording);

    let saved = TrafficConfig {
        recording: true,
        ..TrafficConfig::default()
    };
    service.save_config(saved.clone()).unwrap();
    assert!(project_path.exists());
    let reloaded = TrafficService::load_layered(&user_path, Some(project_path), None);
    assert_eq!(reloaded.config(), saved);
}

#[test]
fn switch_project_reloads_project_config_and_falls_back_to_user() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("traffic.yaml");
    let project_a = temp.path().join("a").join("traffic.yaml");
    let project_b = temp.path().join("b").join("traffic.yaml");
    std::fs::create_dir_all(user_path.parent().unwrap()).unwrap();
    std::fs::create_dir_all(project_a.parent().unwrap()).unwrap();
    std::fs::create_dir_all(project_b.parent().unwrap()).unwrap();
    let user = TrafficConfig {
        recording: false,
        ..TrafficConfig::default()
    };
    let first = TrafficConfig {
        recording: true,
        ..TrafficConfig::default()
    };
    let second = TrafficConfig {
        recording: false,
        ..TrafficConfig::default()
    };
    crate::utils::config_io::write_yaml_atomic(&user_path, &user).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_a, &first).unwrap();
    crate::utils::config_io::write_yaml_atomic(&project_b, &second).unwrap();

    let service = TrafficService::load_layered(&user_path, Some(project_a), None);
    assert!(service.config().recording);
    assert!(service.switch_project(Some(project_b.clone())).is_none());
    assert!(!service.config().recording);
    std::fs::remove_file(project_b).unwrap();
    assert!(service
        .switch_project(Some(temp.path().join("b").join("traffic.yaml")))
        .is_none());
    assert!(!service.config().recording);
}
