use super::*;

#[test]
fn missing_file_yields_defaults_without_creating_it() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = store.snapshot();
    assert_eq!(settings.language, "zh-CN");
    assert_eq!(settings.code_font, CodeFontSettings::default());
    assert!(settings.show_session_entry);
    assert!(!settings.repeater_auto_jump);
    assert!(!settings.onboarding_completed);
    assert_eq!(settings.startup_sound, StartupSoundSettings::default());
    assert!(!settings.startup_sound.enabled);
    assert_eq!(settings.startup_sound.preset, "moyeBell");
    assert_eq!(
        settings.startup_animation,
        StartupAnimationSettings::default()
    );
    assert!(settings.startup_animation.enabled);
    assert_eq!(settings.startup_animation.style, "modern");
    assert_eq!(settings.theme, "light");
    assert_eq!(settings.toolbar_alignment, "center");
    assert!(!settings.native_context_menu);
    assert!(!path.exists());
}

#[test]
fn replace_round_trips_and_survives_restart() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("config").join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        language: "en-US".to_string(),
        code_font: CodeFontSettings {
            family: "  Monaco, monospace  ".to_string(),
            size: 15,
            line_height: 1.6,
        },
        show_session_entry: false,
        repeater_auto_jump: true,
        onboarding_completed: true,
        startup_sound: StartupSoundSettings {
            enabled: false,
            preset: "nightChime".to_string(),
        },
        theme: "dark".to_string(),
        toolbar_alignment: "right".to_string(),
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert_eq!(saved.code_font.family, "Monaco, monospace");
    assert!(!saved.show_session_entry);
    assert!(saved.repeater_auto_jump);
    assert!(saved.onboarding_completed);
    assert!(!saved.startup_sound.enabled);
    assert_eq!(saved.startup_sound.preset, "nightChime");
    assert_eq!(saved.theme, "dark");
    assert_eq!(saved.toolbar_alignment, "right");
    assert_eq!(store.snapshot(), saved);
    assert_eq!(UiSettingsStore::load(path).snapshot(), saved);
}

#[test]
fn rejects_invalid_values() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));

    let invalid = [
        UiSettings {
            language: "fr-FR".to_string(),
            ..UiSettings::default()
        },
        UiSettings {
            code_font: CodeFontSettings {
                family: "   ".to_string(),
                ..CodeFontSettings::default()
            },
            ..UiSettings::default()
        },
        UiSettings {
            code_font: CodeFontSettings {
                size: 4,
                ..CodeFontSettings::default()
            },
            ..UiSettings::default()
        },
        UiSettings {
            code_font: CodeFontSettings {
                line_height: 3.0,
                ..CodeFontSettings::default()
            },
            ..UiSettings::default()
        },
        UiSettings {
            startup_sound: StartupSoundSettings {
                preset: "bogusPreset".to_string(),
                ..StartupSoundSettings::default()
            },
            ..UiSettings::default()
        },
        UiSettings {
            theme: "Dark".to_string(),
            ..UiSettings::default()
        },
        UiSettings {
            toolbar_alignment: "middle".to_string(),
            ..UiSettings::default()
        },
    ];
    for settings in invalid {
        assert!(store.replace(settings).is_err());
    }
    assert_eq!(store.snapshot(), UiSettings::default());
}

#[test]
fn invalid_startup_sound_preset_is_rejected_and_keeps_snapshot() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    let before = store.snapshot();

    let settings = UiSettings {
        onboarding_completed: true,
        startup_sound: StartupSoundSettings {
            enabled: false,
            preset: "MOYE_BELL".to_string(),
        },
        ..UiSettings::default()
    };
    assert!(store.replace(settings).is_err());
    assert_eq!(store.snapshot(), before);
}

#[test]
fn corrupted_file_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"language: [").unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}

#[test]
fn unsupported_language_in_file_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 1\nlanguage: de-DE\n").unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}

#[test]
fn unknown_startup_sound_preset_in_file_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 1\nlanguage: zh-CN\nstartupSound:\n  enabled: true\n  preset: fogHorn\n",
    )
    .unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}

#[test]
fn legacy_file_without_session_entry_defaults_to_visible() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 1\nlanguage: en-US\ncodeFont:\n  family: Monaco\n  size: 14\n  lineHeight: 1.5\n",
    )
    .unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.language, "en-US");
    assert!(settings.show_session_entry);
    assert!(!settings.show_authz_entry);
    assert!(!settings.repeater_auto_jump);
    assert!(!settings.onboarding_completed);
    assert_eq!(settings.startup_sound, StartupSoundSettings::default());
    assert_eq!(settings.theme, "light");
    assert_eq!(settings.toolbar_alignment, "center");
}

#[test]
fn legacy_default_font_family_migrates_on_load() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 1\nlanguage: en-US\ncodeFont:\n  family: JetBrains Mono, Monaco, Consolas, monospace\n  size: 15\n  lineHeight: 1.6\n",
    )
    .unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.code_font.family, DEFAULT_CODE_FONT_FAMILY);
    assert_eq!(settings.code_font.size, 15);
    assert_eq!(settings.version, UI_SETTINGS_VERSION);
}

#[test]
fn legacy_explicit_non_default_family_is_not_migrated() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 1\ncodeFont:\n  family: monospace\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.code_font.family, "monospace");
}

#[test]
fn v2_file_with_legacy_family_is_preserved_on_load() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 2\ncodeFont:\n  family: JetBrains Mono, Monaco, Consolas, monospace\n",
    )
    .unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.code_font.family, LEGACY_DEFAULT_CODE_FONT_FAMILY);
}

#[test]
fn v2_left_alignment_migrates_to_center_on_load() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 2\ntoolbarAlignment: left\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.toolbar_alignment, "center");
    assert_eq!(settings.version, UI_SETTINGS_VERSION);
}

#[test]
fn v2_non_left_alignment_is_preserved_on_load() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 2\ntoolbarAlignment: right\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.toolbar_alignment, "right");
}

#[test]
fn v3_left_alignment_is_preserved_on_load() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\ntoolbarAlignment: left\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.toolbar_alignment, "left");
}

#[test]
fn replace_with_left_alignment_is_not_migrated() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        toolbar_alignment: "left".to_string(),
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert_eq!(saved.toolbar_alignment, "left");
    let reloaded = UiSettingsStore::load(path).snapshot();
    assert_eq!(reloaded.toolbar_alignment, "left");
}

#[test]
fn replace_with_legacy_family_is_not_migrated() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        code_font: CodeFontSettings {
            family: LEGACY_DEFAULT_CODE_FONT_FAMILY.to_string(),
            ..CodeFontSettings::default()
        },
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert_eq!(saved.code_font.family, LEGACY_DEFAULT_CODE_FONT_FAMILY);
    let reloaded = UiSettingsStore::load(path).snapshot();
    assert_eq!(reloaded.code_font.family, LEGACY_DEFAULT_CODE_FONT_FAMILY);
}

#[test]
fn authz_entry_round_trips() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        show_authz_entry: true,
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert!(saved.show_authz_entry);
    assert_eq!(UiSettingsStore::load(path).snapshot(), saved);
}

#[test]
fn legacy_file_without_syntax_highlight_defaults_to_enabled() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\nlanguage: zh-CN\ntheme: dark\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert!(settings.syntax_highlight);
}

#[test]
fn syntax_highlight_false_round_trips() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        syntax_highlight: false,
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert!(!saved.syntax_highlight);
    assert_eq!(UiSettingsStore::load(path).snapshot(), saved);
}

#[test]
fn legacy_file_without_list_highlight_defaults_to_enabled() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\nlanguage: zh-CN\ntheme: dark\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert!(settings.method_highlight);
    assert!(settings.status_code_highlight);
}

#[test]
fn list_highlight_false_round_trips() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        method_highlight: false,
        status_code_highlight: false,
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert!(!saved.method_highlight);
    assert!(!saved.status_code_highlight);
    assert_eq!(UiSettingsStore::load(path).snapshot(), saved);
}

#[test]
fn legacy_file_without_native_context_menu_defaults_to_disabled() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\nlanguage: zh-CN\ntheme: dark\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert!(!settings.native_context_menu);
}

#[test]
fn native_context_menu_true_round_trips() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());
    let settings = UiSettings {
        native_context_menu: true,
        ..UiSettings::default()
    };
    let saved = store.replace(settings).unwrap();
    assert!(saved.native_context_menu);
    assert_eq!(UiSettingsStore::load(path).snapshot(), saved);
}

#[test]
fn write_failure_keeps_previous_snapshot() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::create_dir(&path).unwrap();
    let store = UiSettingsStore::load(path);
    let settings = UiSettings {
        language: "en-US".to_string(),
        ..UiSettings::default()
    };
    assert!(store.replace(settings).is_err());
    assert_eq!(store.snapshot(), UiSettings::default());
}
