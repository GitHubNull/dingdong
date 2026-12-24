use super::*;
use crate::settings::ui::{UiSettings, UiSettingsStore, UI_SETTINGS_VERSION};
#[test]
fn datetime_defaults_to_auto_china_pattern() {
    let settings = UiSettings::default();
    assert_eq!(settings.datetime.mode, "auto");
    assert_eq!(settings.datetime.pattern, DEFAULT_DATETIME_PATTERN);
}

#[test]
fn datetime_pattern_validation() {
    // 合法：各国惯用格式与中文格式
    for pattern in [
        "YYYY-MM-DD HH:mm:ss",
        "YYYY-MM-DD HH:mm:ss.SSS",
        "YYYY-MM-DD HH:mm:ss.SSSS",
        "YYYY年MM月DD日 HH时mm分ss秒",
        "MM/DD/YYYY hh:mm:ss A",
        "DD/MM/YYYY HH:mm:ss",
        "DD.MM.YYYY HH:mm:ss",
        "YYYY/MM/DD HH:mm:ss",
    ] {
        assert!(
            validate_datetime_pattern(pattern).is_ok(),
            "pattern should be valid: {pattern}"
        );
    }
    // 非法：空、超长、未知字母、缺必需占位符
    for pattern in [
        "",
        "   ",
        "YYYY-MM-DD HH:mm:ss ZZ",
        "YYYY-MM-DD",
        "HH:mm:ss",
    ] {
        assert!(
            validate_datetime_pattern(pattern).is_err(),
            "pattern should be invalid: {pattern}"
        );
    }
    let too_long = format!("YYYY-MM-DD HH:mm:ss {}", "x".repeat(64));
    assert!(validate_datetime_pattern(&too_long).is_err());
}

#[test]
fn datetime_settings_round_trip() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    let saved = store
        .replace(UiSettings {
            datetime: DatetimeSettings {
                mode: "manual".to_string(),
                pattern: "DD.MM.YYYY HH:mm:ss".to_string(),
            },
            ..UiSettings::default()
        })
        .unwrap();
    assert_eq!(saved.datetime.mode, "manual");
    assert_eq!(saved.datetime.pattern, "DD.MM.YYYY HH:mm:ss");
    let reloaded = UiSettingsStore::load(temp.path().join("ui.yaml"));
    assert_eq!(reloaded.snapshot().datetime, saved.datetime);
}

#[test]
fn datetime_invalid_values_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    let invalid = [
        UiSettings {
            datetime: DatetimeSettings {
                mode: "fixed".to_string(),
                ..DatetimeSettings::default()
            },
            ..UiSettings::default()
        },
        UiSettings {
            datetime: DatetimeSettings {
                mode: "manual".to_string(),
                pattern: "YYYY-MM-DD".to_string(),
            },
            ..UiSettings::default()
        },
    ];
    for settings in invalid {
        assert!(store.replace(settings).is_err());
    }
    assert_eq!(store.snapshot(), UiSettings::default());
}

#[test]
fn legacy_v4_file_without_datetime_loads_with_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        "version: 4\nlanguage: zh-CN\ncodeFont:\n  family: Sarasa Mono SC Web\n  size: 13\n  lineHeight: 1.4\n",
    )
    .unwrap();
    let store = UiSettingsStore::load(path);
    let settings = store.snapshot();
    assert_eq!(settings.version, UI_SETTINGS_VERSION);
    assert_eq!(settings.datetime, DatetimeSettings::default());
}
