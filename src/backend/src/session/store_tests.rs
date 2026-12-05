use std::fs;

use super::*;
use crate::session::model::{SessionField, SessionLocation, UserSession};

fn sample(name: &str) -> SessionConfig {
    SessionConfig {
        sessions: vec![UserSession {
            id: String::new(),
            name: name.to_string(),
            description: String::new(),
            group: String::new(),
            enabled: true,
            active: true,
            fields: vec![SessionField {
                name: "Authorization".to_string(),
                value: "Bearer token".to_string(),
                location: SessionLocation::Header,
                path: String::new(),
            }],
        }],
        ..SessionConfig::default()
    }
}

fn write_config(path: &std::path::Path, config: &SessionConfig) {
    let mut config = config.clone();
    config.normalize();
    fs::write(path, serde_yaml::to_string(&config).unwrap()).unwrap();
}

#[test]
fn loads_user_config_and_fills_ids() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("session.yaml");
    write_config(&user, &sample("user"));
    let store = SessionStore::new(&user, None);
    let (loaded, warning) = store.load();
    assert!(warning.is_none());
    assert_eq!(loaded.sessions[0].name, "user");
    assert!(!loaded.sessions[0].id.is_empty());
    assert_eq!(loaded.default_fields.len(), 18);
}

#[test]
fn project_config_overrides_user() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("session.yaml");
    write_config(&user, &sample("user"));
    let project = temp.path().join("work/config/session.yaml");
    fs::create_dir_all(project.parent().unwrap()).unwrap();
    write_config(&project, &sample("project"));

    let store = SessionStore::new(&user, Some(project));
    let (loaded, warning) = store.load();
    assert!(warning.is_none());
    assert_eq!(loaded.sessions[0].name, "project");
}

#[test]
fn invalid_project_config_falls_back_to_user() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("session.yaml");
    write_config(&user, &sample("user"));
    let project = temp.path().join("bad.yaml");
    fs::write(&project, "version: 99\nsessions: []\n").unwrap();
    let store = SessionStore::new(&user, Some(project));
    let (loaded, warning) = store.load();
    assert!(warning.unwrap().contains("工程会话配置无效"));
    assert_eq!(loaded.sessions[0].name, "user");
}

#[test]
fn invalid_user_config_falls_back_to_default() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("session.yaml");
    fs::write(
        &user,
        "version: 1\nsessions:\n  - name: a\n    active: true\n  - name: b\n    active: true\n",
    )
    .unwrap();
    let store = SessionStore::new(&user, None);
    let (config, warning) = store.load();
    assert!(warning.unwrap().contains("只能激活一个会话"));
    assert!(config.sessions.is_empty());
    assert!(config.auto_replace);
}

#[test]
fn high_version_is_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let user = temp.path().join("session.yaml");
    fs::write(&user, "version: 9\nsessions: []\n").unwrap();
    let store = SessionStore::new(&user, None);
    let (config, warning) = store.load();
    assert!(warning.unwrap().contains("高于支持"));
    assert!(config.sessions.is_empty());
}
