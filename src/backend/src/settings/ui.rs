//! 用户级界面设置（config/ui.yaml）：界面语言与报文等宽字体。

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

pub const UI_SETTINGS_VERSION: u32 = 1;
pub const SUPPORTED_LANGUAGES: [&str; 2] = ["zh-CN", "en-US"];
pub const CODE_FONT_SIZE_MIN: u32 = 10;
pub const CODE_FONT_SIZE_MAX: u32 = 24;
pub const CODE_FONT_LINE_HEIGHT_MIN: f64 = 1.0;
pub const CODE_FONT_LINE_HEIGHT_MAX: f64 = 2.0;
const MAX_FONT_FAMILY_LEN: usize = 200;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CodeFontSettings {
    pub family: String,
    pub size: u32,
    pub line_height: f64,
}

impl Default for CodeFontSettings {
    fn default() -> Self {
        Self {
            family: "JetBrains Mono, Monaco, Consolas, monospace".to_string(),
            size: 13,
            line_height: 1.4,
        }
    }
}

impl CodeFontSettings {
    pub fn validate(&self) -> Result<(), String> {
        if self.family.trim().is_empty() {
            return Err("报文等宽字体族不能为空".to_string());
        }
        if self.family.len() > MAX_FONT_FAMILY_LEN {
            return Err(format!("报文等宽字体族不能超过 {MAX_FONT_FAMILY_LEN} 字节"));
        }
        if !(CODE_FONT_SIZE_MIN..=CODE_FONT_SIZE_MAX).contains(&self.size) {
            return Err(format!(
                "报文等宽字号必须在 {CODE_FONT_SIZE_MIN}-{CODE_FONT_SIZE_MAX} 之间"
            ));
        }
        if !self.line_height.is_finite()
            || !(CODE_FONT_LINE_HEIGHT_MIN..=CODE_FONT_LINE_HEIGHT_MAX).contains(&self.line_height)
        {
            return Err(format!(
                "报文等宽行高必须在 {CODE_FONT_LINE_HEIGHT_MIN}-{CODE_FONT_LINE_HEIGHT_MAX} 之间"
            ));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UiSettings {
    pub version: u32,
    pub language: String,
    pub code_font: CodeFontSettings,
    /// 会话管理模块入口显隐；容器级 `default` 保证旧文件缺字段时为 true。
    pub show_session_entry: bool,
    /// 权限测试模块入口显隐；容器级 `default` 保证旧文件缺字段时为 false（默认不显示）。
    pub show_authz_entry: bool,
    /// 发送到重放后自动跳转并定位条目；容器级 `default` 保证旧文件缺字段时为 false。
    pub repeater_auto_jump: bool,
}

impl Default for UiSettings {
    fn default() -> Self {
        Self {
            version: UI_SETTINGS_VERSION,
            language: "zh-CN".to_string(),
            code_font: CodeFontSettings::default(),
            show_session_entry: true,
            show_authz_entry: false,
            repeater_auto_jump: false,
        }
    }
}

impl UiSettings {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != UI_SETTINGS_VERSION {
            return Err(format!(
                "不支持的界面设置版本 {}，期望 {UI_SETTINGS_VERSION}",
                self.version
            ));
        }
        if !SUPPORTED_LANGUAGES.contains(&self.language.as_str()) {
            return Err(format!("不支持的界面语言: {}", self.language));
        }
        self.code_font.validate()
    }

    pub fn normalized(mut self) -> Result<Self, String> {
        if self.version > UI_SETTINGS_VERSION {
            return Err(format!(
                "界面设置版本 {} 高于支持的 {UI_SETTINGS_VERSION}",
                self.version
            ));
        }
        self.version = UI_SETTINGS_VERSION;
        self.code_font.family = self.code_font.family.trim().to_string();
        self.validate()?;
        Ok(self)
    }
}

pub struct UiSettingsStore {
    path: PathBuf,
    settings: Mutex<UiSettings>,
}

impl UiSettingsStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let loaded = load_yaml::<UiSettings>(&path, MAX_CONFIG_BYTES);
        let mut warning = loaded.warning;
        let settings = match loaded.value {
            Some(settings) => match settings.normalized() {
                Ok(settings) => settings,
                Err(error) => {
                    warning = Some(format!("{error}; 已回退默认界面设置"));
                    UiSettings::default()
                }
            },
            None => UiSettings::default(),
        };
        if let Some(warning) = warning {
            tracing::warn!(path = %path.display(), %warning, "failed to load ui settings; using defaults");
        }
        Self {
            path,
            settings: Mutex::new(settings),
        }
    }

    pub fn snapshot(&self) -> UiSettings {
        self.lock().clone()
    }

    /// 校验并原子写盘，成功后发布到内存。
    pub fn replace(&self, settings: UiSettings) -> Result<UiSettings, String> {
        let settings = settings.normalized()?;
        write_yaml_atomic(&self.path, &settings)
            .map_err(|error| format!("保存界面设置失败: {error}"))?;
        *self.lock() = settings.clone();
        Ok(settings)
    }

    fn lock(&self) -> MutexGuard<'_, UiSettings> {
        self.settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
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
            ..UiSettings::default()
        };
        let saved = store.replace(settings).unwrap();
        assert_eq!(saved.code_font.family, "Monaco, monospace");
        assert!(!saved.show_session_entry);
        assert!(saved.repeater_auto_jump);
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
        ];
        for settings in invalid {
            assert!(store.replace(settings).is_err());
        }
        assert_eq!(store.snapshot(), UiSettings::default());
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
}
