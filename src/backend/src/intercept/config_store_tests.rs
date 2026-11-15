use std::path::Path;

use super::*;
use crate::intercept::rules::{BooleanOperator, InterceptHttpRule, MatchRelationship, MatchType};

fn rule(id: &str) -> InterceptHttpRule {
    InterceptHttpRule {
        id: id.to_string(),
        enabled: true,
        operator: BooleanOperator::And,
        match_type: MatchType::Url,
        relationship: MatchRelationship::Matches,
        condition: "example".to_string(),
    }
}

fn config_with(id: &str) -> InterceptConfig {
    let mut config = InterceptConfig::default();
    config.request.rules = vec![rule(id)];
    config
}

fn write(path: &Path, text: &str) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

#[test]
fn project_config_overrides_user_and_save_stays_in_project() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("intercept.yaml");
    let project_path = temp
        .path()
        .join("work")
        .join("config")
        .join("intercept.yaml");
    write(
        &user_path,
        &serde_yaml::to_string(&config_with("user")).unwrap(),
    );
    write(
        &project_path,
        &serde_yaml::to_string(&config_with("project")).unwrap(),
    );

    let store = InterceptConfigStore::new(&user_path, Some(project_path.clone()), None);
    let (config, warning) = store.load();
    assert!(warning.is_none());
    assert_eq!(config.request.rules[0].id, "project");

    std::fs::remove_file(&project_path).unwrap();
    let (config, _) = store.load();
    assert_eq!(config.request.rules[0].id, "user");

    store.save(&config_with("saved")).unwrap();
    let reloaded = InterceptConfigStore::new(&user_path, Some(project_path), None);
    assert_eq!(reloaded.load().0.request.rules[0].id, "saved");
}

#[test]
fn migrates_v1_glob_rules_into_regex_chain() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("intercept.yaml");
    write(
        &user_path,
        "version: 1\nrules:\n  - id: old\n    pattern: '*api*'\n    method: POST\n    enabled: true\n",
    );
    let (config, warning) = InterceptConfigStore::new(&user_path, None, None).load();
    assert_eq!(config.version, RULES_VERSION);
    assert_eq!(config.request.rules.len(), 2);
    assert_eq!(config.request.rules[0].operator, BooleanOperator::And);
    assert_eq!(config.request.rules[1].operator, BooleanOperator::And);
    assert!(config.request.rules[1].condition.starts_with("^.*api.*$"));
    assert!(warning.unwrap().contains("迁移"));
}

#[test]
fn invalid_or_future_config_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let user_path = temp.path().join("config").join("intercept.yaml");
    write(&user_path, "version: 99\nrequest:\n  enabled: true\n");
    let (config, warning) = InterceptConfigStore::new(&user_path, None, None).load();
    assert!(!config.response.enabled);
    assert!(warning.unwrap().contains("高于支持"));

    write(
        &user_path,
        "version: 2\nrequest:\n  enabled: true\n  rules:\n    - id: bad\n      matchType: url\n      relationship: matches\n      condition: '('\n",
    );
    let (config, warning) = InterceptConfigStore::new(&user_path, None, None).load();
    assert!(config.request.rules.is_empty());
    assert!(warning.unwrap().contains("正则无效"));
}
