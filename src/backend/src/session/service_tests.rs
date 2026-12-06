use std::collections::HashMap;
use std::sync::{Arc, RwLock};

use crate::scope::{ScopeConfig, ScopeRule};

use super::{SessionChannel, SessionService};
use crate::session::model::{
    SessionConfig, SessionField, SessionLocation, SessionModules, SessionScope, SessionScopeMode,
    UserSession,
};

fn active_session() -> UserSession {
    UserSession {
        id: "s1".to_string(),
        name: "管理员".to_string(),
        description: String::new(),
        group: String::new(),
        enabled: true,
        active: true,
        fields: vec![SessionField {
            name: "Authorization".to_string(),
            value: "Bearer admin".to_string(),
            location: SessionLocation::Header,
            path: String::new(),
        }],
    }
}

fn service_with(config: SessionConfig) -> SessionService {
    SessionService {
        store: RwLock::new(None),
        config: RwLock::new(Arc::new(config)),
    }
}

fn config_with(session: UserSession) -> SessionConfig {
    SessionConfig {
        sessions: vec![session],
        ..SessionConfig::default()
    }
}

fn request() -> (HashMap<String, String>, Vec<u8>) {
    (
        HashMap::from([("authorization".to_string(), "Bearer guest".to_string())]),
        Vec::new(),
    )
}

#[test]
fn applies_active_session_with_defaults() {
    let service = service_with(config_with(active_session()));
    let (mut headers, mut body) = request();
    let hit = service.apply_if_enabled(
        SessionChannel::Repeater,
        "https://a.test/api",
        &ScopeConfig::default(),
        &mut headers,
        &mut body,
    );
    assert_eq!(hit.as_deref(), Some("管理员"));
    assert_eq!(headers.get("authorization").unwrap(), "Bearer admin");
}

#[test]
fn skips_when_no_active_session() {
    let mut config = config_with(active_session());
    config.sessions[0].active = false;
    let service = service_with(config);
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
    assert_eq!(headers.get("authorization").unwrap(), "Bearer guest");
}

#[test]
fn disabled_session_is_never_applied() {
    let mut session = active_session();
    session.enabled = false;
    let service = service_with(config_with(session));
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
}

#[test]
fn skips_when_auto_replace_is_off() {
    let mut config = config_with(active_session());
    config.auto_replace = false;
    let service = service_with(config);
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Intruder,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
}

#[test]
fn channel_switch_is_respected() {
    let mut config = config_with(active_session());
    config.modules = SessionModules {
        repeater: false,
        intruder: true,
        proxy: false,
        authz: false,
    };
    let service = service_with(config);

    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
    assert_eq!(headers.get("authorization").unwrap(), "Bearer guest");

    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Intruder,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_some());
    assert_eq!(headers.get("authorization").unwrap(), "Bearer admin");
}

#[test]
fn proxy_channel_is_off_by_default() {
    let service = service_with(config_with(active_session()));
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Proxy,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
    assert_eq!(headers.get("authorization").unwrap(), "Bearer guest");
}

#[test]
fn proxy_channel_applies_when_enabled() {
    let mut config = config_with(active_session());
    config.modules.proxy = true;
    let service = service_with(config);
    let (mut headers, mut body) = request();
    let hit = service.apply_if_enabled(
        SessionChannel::Proxy,
        "https://a.test/api",
        &ScopeConfig::default(),
        &mut headers,
        &mut body,
    );
    assert_eq!(hit.as_deref(), Some("管理员"));
    assert_eq!(headers.get("authorization").unwrap(), "Bearer admin");
}

#[test]
fn custom_scope_requires_path_boundary() {
    let mut config = config_with(active_session());
    config.scope = SessionScope {
        mode: SessionScopeMode::Custom,
        custom_prefixes: vec![
            "https://a.test/api".to_string(),
            "https://b.test/".to_string(),
        ],
    };
    let service = service_with(config);
    let matches = |url: &str| {
        let (mut headers, mut body) = request();
        service
            .apply_if_enabled(
                SessionChannel::Repeater,
                url,
                &ScopeConfig::default(),
                &mut headers,
                &mut body,
            )
            .is_some()
    };
    assert!(matches("https://a.test/api/users"));
    assert!(matches("https://a.test/api?x=1"));
    assert!(!matches("https://a.test/apix"));
    assert!(matches("https://b.test/users"));
    assert!(!matches("https://c.test/api"));
}

#[test]
fn target_scope_mode_uses_scope_config() {
    let mut config = config_with(active_session());
    config.scope.mode = SessionScopeMode::TargetScope;
    let service = service_with(config);
    let scope = ScopeConfig {
        includes: vec![ScopeRule {
            prefix: "http://a.test".to_string(),
            ..ScopeRule::default()
        }],
        ..ScopeConfig::default()
    };
    let mut headers = HashMap::new();
    let mut body = Vec::new();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "http://a.test/x",
            &scope,
            &mut headers,
            &mut body,
        )
        .is_some());
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "http://other.test/x",
            &scope,
            &mut headers,
            &mut body,
        )
        .is_none());
}

#[test]
fn target_scope_mode_with_empty_scope_never_applies() {
    let mut config = config_with(active_session());
    config.scope.mode = SessionScopeMode::TargetScope;
    let service = service_with(config);
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Repeater,
            "http://a.test/x",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
}

#[test]
fn custom_scope_without_prefixes_never_applies() {
    let mut config = config_with(active_session());
    config.scope = SessionScope {
        mode: SessionScopeMode::Custom,
        custom_prefixes: Vec::new(),
    };
    let service = service_with(config);
    let (mut headers, mut body) = request();
    assert!(service
        .apply_if_enabled(
            SessionChannel::Intruder,
            "https://a.test/api",
            &ScopeConfig::default(),
            &mut headers,
            &mut body,
        )
        .is_none());
}
