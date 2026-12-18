use serde_json::{json, Value};

use super::*;
use crate::environment::EnvironmentConfig;
use crate::intercept::InterceptConfig;
use crate::mock::MockConfig;
use crate::proxy_auto::ProxyAutoConfig;
use crate::scope::ScopeConfig;
use crate::session::SessionConfig;
use crate::settings::ui::{
    CodeFontSettings, StartupSoundSettings, DEFAULT_CODE_FONT_FAMILY,
    LEGACY_DEFAULT_CODE_FONT_FAMILY,
};
use crate::traffic::TrafficConfig;

fn yaml_of(bundle: &SettingsBundle) -> Vec<u8> {
    serde_yaml::to_string(bundle).unwrap().into_bytes()
}

fn default_level_value(kind: ScopedKind) -> Value {
    match kind {
        ScopedKind::Scope => serde_json::to_value(ScopeConfig::default()).unwrap(),
        ScopedKind::Intercept => serde_json::to_value(InterceptConfig::default()).unwrap(),
        ScopedKind::Traffic => serde_json::to_value(TrafficConfig::default()).unwrap(),
        ScopedKind::Mock => serde_json::to_value(MockConfig::default()).unwrap(),
        ScopedKind::ProxyAuto => serde_json::to_value(ProxyAutoConfig::default()).unwrap(),
        ScopedKind::Session => serde_json::to_value(SessionConfig::default()).unwrap(),
        ScopedKind::Environment => serde_json::to_value(EnvironmentConfig::default()).unwrap(),
        ScopedKind::Pipeline => {
            serde_json::to_value(crate::pipeline::PipelineConfig::default()).unwrap()
        }
    }
}

fn sample_bundle() -> SettingsBundle {
    SettingsBundle {
        format: FORMAT_TAG.to_string(),
        version: BUNDLE_VERSION,
        exported_at: Some("2026-11-28T12:00:00+08:00".to_string()),
        user: Some(UserBundle {
            proxy: Some(ProxyBundle {
                listeners: vec![ProxyListener {
                    host: "0.0.0.0".to_string(),
                    port: 8888,
                }],
            }),
            network: Some(NetworkSettings::default()),
            logging: Some(LogSettings::default()),
            projects: Some(preferences(&ProjectUserSettings::default())),
            ui: Some(UiSettings::default()),
            shortcuts: Some(ShortcutsData::default()),
            plugin_configs: vec![PluginConfigEntry {
                id: "demo".to_string(),
                name: "Demo".to_string(),
                config: json!({ "a": 1 }),
            }],
            scope: Some(default_level_value(ScopedKind::Scope)),
            intercept: None,
            traffic: Some(default_level_value(ScopedKind::Traffic)),
            mock: None,
            proxy_auto: None,
            session: None,
            environment: None,
            pipeline: None,
        }),
        project: Some(ProjectBundle {
            intercept: Some(default_level_value(ScopedKind::Intercept)),
            ..ProjectBundle::default()
        }),
    }
}

#[test]
fn bundle_round_trips_through_yaml() {
    let bundle = sample_bundle();
    let parsed = parse_bytes(&yaml_of(&bundle)).unwrap();
    assert_eq!(parsed.format, FORMAT_TAG);
    assert_eq!(parsed.version, BUNDLE_VERSION);
    assert_eq!(parsed.exported_at, bundle.exported_at);

    let user = parsed.user.as_ref().unwrap();
    assert_eq!(user.proxy.as_ref().unwrap().listeners[0].port, 8888);
    assert_eq!(user.plugin_configs[0].config, json!({ "a": 1 }));
    assert!(user.intercept.is_none());
    assert!(user.scoped(ScopedKind::Scope).is_some());
    assert!(user.scoped(ScopedKind::Traffic).is_some());
    assert!(user.scoped(ScopedKind::Mock).is_none());

    let project = parsed.project.as_ref().unwrap();
    assert!(project.scoped(ScopedKind::Intercept).is_some());
    assert!(project.scoped(ScopedKind::Scope).is_none());
}

#[test]
fn parse_rejects_invalid_bundles() {
    let error = parse_bytes(b"format: other\nversion: 1\nproject: {}\n").unwrap_err();
    assert!(error.contains(FORMAT_TAG), "{error}");

    let error = parse_bytes(b"format: dingdong-settings\nversion: 0\nproject: {}\n").unwrap_err();
    assert!(error.contains("版本"), "{error}");

    let error = parse_bytes(b"format: dingdong-settings\nversion: 99\nproject: {}\n").unwrap_err();
    assert!(error.contains("版本"), "{error}");

    let error = parse_bytes(b"format: dingdong-settings\nversion: 1\n").unwrap_err();
    assert!(error.contains("任何设置段落"), "{error}");

    let error =
        parse_bytes(b"format: dingdong-settings\nversion: 1\nuser:\n  bogus: true\n").unwrap_err();
    assert!(error.contains("解析设置包失败"), "{error}");
}

#[test]
fn merge_preferences_overrides_only_present_fields() {
    let mut current = ProjectUserSettings::default();
    current
        .recent_projects
        .push(crate::project::settings::RecentProject {
            path: "/tmp/a.ddproj".to_string(),
            name: "a".to_string(),
            temporary: false,
            last_opened_at: "2026-11-01T00:00:00+08:00".to_string(),
        });
    let prefs = ProjectsPreferences {
        autosave_interval_seconds: Some(30),
        recent_projects_display_limit: Some(12),
        ..ProjectsPreferences::default()
    };
    let merged = merge_preferences(&current, &prefs);
    assert_eq!(merged.autosave_interval_seconds, 30);
    assert_eq!(merged.recent_projects_display_limit, 12);
    assert_eq!(merged.recent_projects.len(), 1);
    assert_eq!(
        merged.temporary_project_name_template,
        current.temporary_project_name_template
    );
    assert_eq!(
        merged.backup_interval_seconds,
        current.backup_interval_seconds
    );
    assert!(merged.backup_enabled);
    merged.validate().unwrap();
}

#[test]
fn decode_network_and_logging_reject_high_versions() {
    let network = NetworkSettings {
        version: 99,
        ..NetworkSettings::default()
    };
    assert!(decode_network(network).is_err());
    assert!(decode_network(NetworkSettings::default()).is_ok());

    let logging = LogSettings {
        version: 99,
        ..LogSettings::default()
    };
    assert!(decode_logging(logging).is_err());
    assert!(decode_logging(LogSettings::default()).is_ok());
}

#[test]
fn decode_ui_and_shortcuts_normalize_and_reject_high_versions() {
    let ui = UiSettings {
        version: 0,
        ..UiSettings::default()
    };
    let ui = decode_ui(ui).unwrap();
    assert_eq!(ui.version, UiSettings::default().version);

    let high = UiSettings {
        version: 99,
        ..UiSettings::default()
    };
    assert!(decode_ui(high).is_err());

    let bad_preset = UiSettings {
        startup_sound: StartupSoundSettings {
            preset: "fogHorn".to_string(),
            ..StartupSoundSettings::default()
        },
        ..UiSettings::default()
    };
    assert!(decode_ui(bad_preset).is_err());

    let shortcuts = ShortcutsData {
        version: 0,
        ..ShortcutsData::default()
    };
    let shortcuts = decode_shortcuts(shortcuts).unwrap();
    assert_eq!(shortcuts.version, ShortcutsData::default().version);

    let high = ShortcutsData {
        version: 99,
        ..ShortcutsData::default()
    };
    assert!(decode_shortcuts(high).is_err());
}

#[test]
fn decode_ui_migrates_only_v1_legacy_default_font_family() {
    let legacy_v1 = UiSettings {
        version: 1,
        code_font: CodeFontSettings {
            family: LEGACY_DEFAULT_CODE_FONT_FAMILY.to_string(),
            ..CodeFontSettings::default()
        },
        ..UiSettings::default()
    };
    let migrated = decode_ui(legacy_v1).unwrap();
    assert_eq!(migrated.code_font.family, DEFAULT_CODE_FONT_FAMILY);
    assert_eq!(migrated.version, UiSettings::default().version);

    let explicit_v2 = UiSettings {
        version: 2,
        code_font: CodeFontSettings {
            family: LEGACY_DEFAULT_CODE_FONT_FAMILY.to_string(),
            ..CodeFontSettings::default()
        },
        ..UiSettings::default()
    };
    let kept = decode_ui(explicit_v2).unwrap();
    assert_eq!(kept.code_font.family, LEGACY_DEFAULT_CODE_FONT_FAMILY);

    let custom_v1 = UiSettings {
        version: 1,
        code_font: CodeFontSettings {
            family: "monospace".to_string(),
            ..CodeFontSettings::default()
        },
        ..UiSettings::default()
    };
    assert_eq!(decode_ui(custom_v1).unwrap().code_font.family, "monospace");
}

#[test]
fn decode_ui_migrates_v2_left_toolbar_alignment_to_center() {
    let legacy_v2 = UiSettings {
        version: 2,
        toolbar_alignment: "left".to_string(),
        ..UiSettings::default()
    };
    let migrated = decode_ui(legacy_v2).unwrap();
    assert_eq!(migrated.toolbar_alignment, "center");
    assert_eq!(migrated.version, UiSettings::default().version);

    let explicit_current = UiSettings {
        version: UiSettings::default().version,
        toolbar_alignment: "left".to_string(),
        ..UiSettings::default()
    };
    let kept = decode_ui(explicit_current).unwrap();
    assert_eq!(kept.toolbar_alignment, "left");

    let non_left_v2 = UiSettings {
        version: 2,
        toolbar_alignment: "right".to_string(),
        ..UiSettings::default()
    };
    assert_eq!(decode_ui(non_left_v2).unwrap().toolbar_alignment, "right");
}

#[test]
fn decode_scoped_normalizes_every_kind_and_rejects_invalid() {
    for kind in crate::settings::KINDS {
        let value = decode_scoped(kind, default_level_value(kind))
            .unwrap_or_else(|error| panic!("{kind:?}: {error}"));
        assert!(value.is_object(), "{kind:?}");
        assert!(value.get("version").is_some(), "{kind:?}");
    }

    let mut traffic = default_level_value(ScopedKind::Traffic);
    traffic["filter"]["pathInclude"] = json!("(");
    assert!(decode_scoped(ScopedKind::Traffic, traffic).is_err());
}

#[test]
fn validate_proxy_rejects_bad_listeners_and_accepts_unique() {
    assert!(validate_proxy(&ProxyBundle { listeners: vec![] }).is_err());

    let duplicate = ProxyBundle {
        listeners: vec![
            ProxyListener {
                host: "127.0.0.1".to_string(),
                port: 8888,
            },
            ProxyListener {
                host: "127.0.0.1".to_string(),
                port: 8888,
            },
        ],
    };
    assert!(validate_proxy(&duplicate).is_err());

    let zero_port = ProxyBundle {
        listeners: vec![ProxyListener {
            host: "127.0.0.1".to_string(),
            port: 0,
        }],
    };
    assert!(validate_proxy(&zero_port).is_err());

    let valid = ProxyBundle {
        listeners: vec![
            ProxyListener {
                host: "127.0.0.1".to_string(),
                port: 8888,
            },
            ProxyListener {
                host: "0.0.0.0".to_string(),
                port: 8899,
            },
        ],
    };
    assert_eq!(validate_proxy(&valid).unwrap().len(), 2);
}

#[test]
fn proxy_bundle_maps_loaded_config() {
    let bundle = proxy_bundle(&ProxyConfig::default());
    assert_eq!(bundle.listeners.len(), 1);
    assert_eq!(bundle.listeners[0].host, "0.0.0.0");
    assert_eq!(bundle.listeners[0].port, 8888);
}

#[test]
fn bundle_round_trip_carries_onboarding_and_startup_sound() {
    let mut bundle = sample_bundle();
    let ui = bundle.user.as_mut().unwrap().ui.as_mut().unwrap();
    ui.onboarding_completed = true;
    ui.startup_sound = StartupSoundSettings {
        enabled: false,
        preset: "clearDingdong".to_string(),
    };

    let parsed = parse_bytes(&yaml_of(&bundle)).unwrap();
    let ui = decode_ui(parsed.user.unwrap().ui.unwrap()).unwrap();
    assert!(ui.onboarding_completed);
    assert!(!ui.startup_sound.enabled);
    assert_eq!(ui.startup_sound.preset, "clearDingdong");
}

#[test]
fn legacy_bundle_without_new_ui_fields_uses_defaults() {
    let bytes = b"format: dingdong-settings\nversion: 1\nuser:\n  ui:\n    version: 1\n    language: en-US\n";
    let parsed = parse_bytes(bytes).unwrap();
    let ui = decode_ui(parsed.user.unwrap().ui.unwrap()).unwrap();
    assert!(!ui.onboarding_completed);
    assert_eq!(ui.startup_sound, StartupSoundSettings::default());
}

#[test]
fn bundle_with_invalid_startup_sound_preset_fails_precheck() {
    let bytes = b"format: dingdong-settings\nversion: 1\nuser:\n  ui:\n    version: 1\n    startupSound:\n      enabled: true\n      preset: fogHorn\n";
    let parsed = parse_bytes(bytes).unwrap();
    let ui = parsed.user.unwrap().ui.unwrap();
    assert!(decode_ui(ui).is_err());
}
