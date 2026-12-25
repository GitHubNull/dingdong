use super::*;

#[test]
fn defaults_enable_modern_startup_animation_and_disable_sound() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    let settings = store.snapshot();
    assert!(settings.startup_animation.enabled);
    assert_eq!(settings.startup_animation.style, "modern");
    assert!(!settings.startup_sound.enabled);
}

#[test]
fn all_three_animation_styles_round_trip_and_invalid_style_is_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    let store = UiSettingsStore::load(path.clone());

    for style in SUPPORTED_STARTUP_ANIMATION_STYLES {
        let saved = store
            .replace(UiSettings {
                startup_animation: StartupAnimationSettings {
                    enabled: true,
                    style: style.to_string(),
                },
                startup_sound: StartupSoundSettings {
                    enabled: false,
                    ..StartupSoundSettings::default()
                },
                ..UiSettings::default()
            })
            .unwrap();
        assert_eq!(saved.startup_animation.style, style);
        assert_eq!(UiSettingsStore::load(path.clone()).snapshot(), saved);
    }

    let before = store.snapshot();
    let bad = store.replace(UiSettings {
        startup_animation: StartupAnimationSettings {
            enabled: true,
            style: "retro".to_string(),
        },
        ..UiSettings::default()
    });
    assert!(bad.is_err());
    assert_eq!(store.snapshot(), before);
}

#[test]
fn animation_and_sound_are_mutually_exclusive_on_replace() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    let before = store.snapshot();

    let both_on = store.replace(UiSettings {
        startup_animation: StartupAnimationSettings {
            enabled: true,
            style: "modern".to_string(),
        },
        startup_sound: StartupSoundSettings {
            enabled: true,
            preset: "moyeBell".to_string(),
        },
        ..UiSettings::default()
    });
    assert!(both_on.is_err());
    assert_eq!(store.snapshot(), before);

    // 仅开启提示音、关闭动画：合法
    let sound_only = store
        .replace(UiSettings {
            startup_animation: StartupAnimationSettings {
                enabled: false,
                style: "elegant".to_string(),
            },
            startup_sound: StartupSoundSettings {
                enabled: true,
                preset: "clearDingdong".to_string(),
            },
            ..UiSettings::default()
        })
        .unwrap();
    assert!(!sound_only.startup_animation.enabled);
    assert!(sound_only.startup_sound.enabled);

    // 两者都关闭：合法
    let both_off = store
        .replace(UiSettings {
            startup_animation: StartupAnimationSettings {
                enabled: false,
                style: "playful".to_string(),
            },
            startup_sound: StartupSoundSettings {
                enabled: false,
                preset: "nightChime".to_string(),
            },
            ..UiSettings::default()
        })
        .unwrap();
    assert!(!both_off.startup_animation.enabled);
    assert!(!both_off.startup_sound.enabled);
}

#[test]
fn v3_file_with_sound_enabled_migrates_to_v4_with_animation_taking_precedence() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 3\nlanguage: zh-CN\nstartupSound:\n  enabled: true\n  preset: clearDingdong\n",
    )
    .unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.version, UI_SETTINGS_VERSION);
    assert!(settings.startup_animation.enabled);
    assert_eq!(settings.startup_animation.style, "modern");
    assert!(!settings.startup_sound.enabled);
    assert_eq!(settings.startup_sound.preset, "clearDingdong");
}

#[test]
fn v4_file_with_both_enabled_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 4\nstartupAnimation:\n  enabled: true\n  style: modern\nstartupSound:\n  enabled: true\n  preset: moyeBell\n",
    )
    .unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}

#[test]
fn invalid_startup_animation_style_in_file_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 4\nstartupAnimation:\n  enabled: true\n  style: bogus\n",
    )
    .unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}
