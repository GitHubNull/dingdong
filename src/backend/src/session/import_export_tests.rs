use super::{export_yaml, import_yaml};
use crate::session::model::{SessionConfig, SessionField, SessionLocation, UserSession};

fn field(name: &str, value: &str, location: SessionLocation, path: &str) -> SessionField {
    SessionField {
        name: name.to_string(),
        value: value.to_string(),
        location,
        path: path.to_string(),
    }
}

fn sample_config() -> SessionConfig {
    SessionConfig {
        sessions: vec![UserSession {
            id: "id-1".to_string(),
            name: "alice".to_string(),
            description: "管理员".to_string(),
            group: "生产".to_string(),
            enabled: true,
            active: true,
            fields: vec![
                field("Cookie", "a=1", SessionLocation::Header, "Cookie"),
                field("token", "t1", SessionLocation::BodyJson, "auth.token"),
                field("xml-token", "x1", SessionLocation::BodyXml, "/root/token"),
                field("csrf", "c1", SessionLocation::BodyForm, "csrf"),
                field("sid", "s1", SessionLocation::BodyUrlencoded, "sid"),
            ],
        }],
        ..SessionConfig::default()
    }
}

#[test]
fn export_uses_reference_format() {
    let yaml = export_yaml(&sample_config()).expect("export should succeed");
    assert!(yaml.contains("version: '1.0'"));
    assert!(yaml.contains("exportTime:"));
    assert!(yaml.contains("groupName: 生产"));
    assert!(yaml.contains("location: BODY_JSON"));
    assert!(yaml.contains("path: auth.token"));
    assert!(!yaml.contains("builtin"));
}

#[test]
fn export_then_import_round_trips() {
    let yaml = export_yaml(&sample_config()).expect("export should succeed");
    let (sessions, skipped) = import_yaml(&yaml).expect("import should succeed");
    assert_eq!(skipped, 0);
    assert_eq!(sessions.len(), 1);
    let session = &sessions[0];
    assert!(session.id.is_empty());
    assert_eq!(session.name, "alice");
    assert_eq!(session.description, "管理员");
    assert_eq!(session.group, "生产");
    assert!(session.enabled);
    assert!(session.active);
    assert_eq!(session.fields.len(), 5);
    assert_eq!(session.fields[1].location, SessionLocation::BodyJson);
    assert_eq!(session.fields[1].path, "auth.token");
    assert_eq!(session.fields[1].value, "t1");
    assert_eq!(session.fields[3].location, SessionLocation::BodyForm);
}

#[test]
fn export_rejects_empty_sessions() {
    assert!(export_yaml(&SessionConfig::default()).is_err());
}

#[test]
fn import_rejects_missing_version_or_sessions() {
    assert!(import_yaml("sessions:\n  - name: a\n").is_err());
    assert!(import_yaml("version: '1.0'\nsessions: []\n").is_err());
    assert!(import_yaml("version: '1.0'\n").is_err());
    assert!(import_yaml("").is_err());
}

#[test]
fn import_tolerates_numeric_version_and_skips_invalid_entries() {
    let yaml = "version: 1.0\nsessions:\n  - name: a\n  - just-a-string\n  - name: b\n    location: nope\n    fields:\n      - name: Cookie\n        value: c\n        location: UNKNOWN\n        path: Cookie\n      - name: body\n        value: v\n        location: BODY_JSON\n        path: ''\n";
    let (sessions, skipped) = import_yaml(yaml).expect("import should succeed");
    assert_eq!(skipped, 1);
    assert_eq!(sessions.len(), 2);
    let session = sessions.iter().find(|session| session.name == "b").unwrap();
    assert_eq!(session.fields.len(), 1);
    assert_eq!(session.fields[0].location, SessionLocation::Header);
    assert_eq!(session.fields[0].path, "Cookie");
}

#[test]
fn import_disabled_session_drops_active() {
    let yaml = "version: '1.0'\nsessions:\n  - name: a\n    enabled: false\n    active: true\n";
    let (sessions, _) = import_yaml(yaml).expect("import should succeed");
    assert!(!sessions[0].enabled);
    assert!(!sessions[0].active);
}

#[test]
fn import_all_skipped_is_rejected() {
    let yaml = "version: '1.0'\nsessions:\n  - name: ''\n";
    assert!(import_yaml(yaml).is_err());
}
