use std::fs;

use super::*;
use crate::mock::model::{MockMatchType, MockResponse, MockRule};

fn sample(name: &str) -> MockConfig {
    MockConfig {
        rules: vec![MockRule {
            id: String::new(),
            name: name.to_string(),
            enabled: true,
            priority: 0,
            method: String::new(),
            match_type: MockMatchType::Equals,
            pattern: "https://a.test/".to_string(),
            response: MockResponse::default(),
        }],
        ..MockConfig::default()
    }
}

#[test]
fn saves_to_user_path_when_no_project() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("mock.yaml");
    let store = MockStore::new(&user, None, None);
    let saved = store.save(&sample("user")).unwrap();
    assert!(user.exists());
    assert_eq!(saved.rules[0].name, "user");
    let (loaded, warning) = store.load();
    assert!(warning.is_none());
    assert_eq!(loaded.rules[0].name, "user");
    assert!(!loaded.rules[0].id.is_empty());
}

#[test]
fn project_config_overrides_user_and_save_writes_project() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("mock.yaml");
    fs::write(
        &user,
        "version: 1\nrules:\n  - name: user\n    pattern: u\n    response:\n      type: static\n",
    )
    .unwrap();
    let project = temp.path().join("work/config/mock.yaml");
    fs::create_dir_all(project.parent().unwrap()).unwrap();
    fs::write(
        &project,
        "version: 1\nrules:\n  - name: project\n    pattern: p\n    response:\n      type: static\n",
    )
    .unwrap();
    let store = MockStore::new(&user, Some(project.clone()), None);
    let (loaded, warning) = store.load();
    assert!(warning.is_none());
    assert_eq!(loaded.rules[0].name, "project");

    store.save(&sample("updated")).unwrap();
    let text = fs::read_to_string(&project).unwrap();
    assert!(text.contains("updated"));
    let user_text = fs::read_to_string(&user).unwrap();
    assert!(user_text.contains("user"));
}

#[test]
fn invalid_project_config_falls_back_to_user() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("mock.yaml");
    fs::write(
        &user,
        "version: 1\nrules:\n  - name: user\n    pattern: u\n    response:\n      type: static\n",
    )
    .unwrap();
    let project = temp.path().join("bad.yaml");
    fs::write(&project, "version: 99\nrules: []\n").unwrap();
    let store = MockStore::new(&user, Some(project), None);
    let (loaded, warning) = store.load();
    assert!(warning.unwrap().contains("工程 Mock 配置无效"));
    assert_eq!(loaded.rules[0].name, "user");
}

#[test]
fn invalid_user_config_falls_back_to_default() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("mock.yaml");
    fs::write(
        &user,
        "version: 1\nrules: [{name: bad, enabled: true, pattern: '(', matchType: regex}]",
    )
    .unwrap();
    let store = MockStore::new(&user, None, None);
    let (config, warning) = store.load();
    assert!(warning.unwrap().contains("正则无效"));
    assert!(config.rules.is_empty());
    assert!(config.enabled);
}

#[test]
fn save_rejects_invalid_config() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("mock.yaml");
    let store = MockStore::new(&user, None, None);
    let mut config = sample("bad");
    config.rules[0].match_type = MockMatchType::Regex;
    config.rules[0].pattern = "(".to_string();
    assert!(store.save(&config).unwrap_err().contains("正则无效"));
    assert!(!user.exists());
}
