//! 用户级界面设置（config/ui.yaml）：界面语言与报文等宽字体。

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

pub const UI_SETTINGS_VERSION: u32 = 5;
/// 1.x 的默认报文字体栈；v1 配置/设置包加载时迁移为新内置默认。
pub const LEGACY_DEFAULT_CODE_FONT_FAMILY: &str = "JetBrains Mono, Monaco, Consolas, monospace";
pub const DEFAULT_CODE_FONT_FAMILY: &str =
    "Sarasa Mono SC Web, Sarasa Mono SC, JetBrains Mono, Monaco, Consolas, monospace";
pub const SUPPORTED_LANGUAGES: [&str; 2] = ["zh-CN", "en-US"];
pub const SUPPORTED_STARTUP_SOUND_PRESETS: [&str; 3] = ["moyeBell", "clearDingdong", "nightChime"];
pub const SUPPORTED_STARTUP_ANIMATION_STYLES: [&str; 3] = ["modern", "elegant", "playful"];
pub const SUPPORTED_THEMES: [&str; 2] = ["light", "dark"];
pub const SUPPORTED_TOOLBAR_ALIGNMENTS: [&str; 3] = ["left", "center", "right"];
pub const CODE_FONT_SIZE_MIN: u32 = 10;
pub const CODE_FONT_SIZE_MAX: u32 = 24;
pub const CODE_FONT_LINE_HEIGHT_MIN: f64 = 1.0;
pub const CODE_FONT_LINE_HEIGHT_MAX: f64 = 2.0;
pub const TRAFFIC_MONITOR_INTERVAL_MIN_MS: u64 = 1500;
pub const TRAFFIC_MONITOR_INTERVAL_MAX_MS: u64 = 15000;
pub const TRAFFIC_MONITOR_INTERVAL_DEFAULT_MS: u64 = 5000;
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
            family: DEFAULT_CODE_FONT_FAMILY.to_string(),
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
pub struct StartupSoundSettings {
    pub enabled: bool,
    /// 启动音效预设；白名单见 [`SUPPORTED_STARTUP_SOUND_PRESETS`]。
    pub preset: String,
}

impl Default for StartupSoundSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            preset: "moyeBell".to_string(),
        }
    }
}

impl StartupSoundSettings {
    pub fn validate(&self) -> Result<(), String> {
        if !SUPPORTED_STARTUP_SOUND_PRESETS.contains(&self.preset.as_str()) {
            return Err(format!("不支持的启动音效预设: {}", self.preset));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StartupAnimationSettings {
    pub enabled: bool,
    /// 启动动画风格；白名单见 [`SUPPORTED_STARTUP_ANIMATION_STYLES`]。
    pub style: String,
}

impl Default for StartupAnimationSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            style: "modern".to_string(),
        }
    }
}

impl StartupAnimationSettings {
    pub fn validate(&self) -> Result<(), String> {
        if !SUPPORTED_STARTUP_ANIMATION_STYLES.contains(&self.style.as_str()) {
            return Err(format!("不支持的启动动画风格: {}", self.style));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TrafficMonitorSettings {
    /// 状态栏流量心电图开关；容器级 `default` 保证旧文件缺字段时为 true。
    pub enabled: bool,
    /// 采样间隔（毫秒），范围见 `TRAFFIC_MONITOR_INTERVAL_MIN_MS..=MAX`；缺字段时为 5000。
    pub interval_ms: u64,
}

impl Default for TrafficMonitorSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            interval_ms: TRAFFIC_MONITOR_INTERVAL_DEFAULT_MS,
        }
    }
}

impl TrafficMonitorSettings {
    pub fn validate(&self) -> Result<(), String> {
        if !(TRAFFIC_MONITOR_INTERVAL_MIN_MS..=TRAFFIC_MONITOR_INTERVAL_MAX_MS)
            .contains(&self.interval_ms)
        {
            return Err(format!(
                "流量心电图采样间隔必须在 {TRAFFIC_MONITOR_INTERVAL_MIN_MS}-{TRAFFIC_MONITOR_INTERVAL_MAX_MS} 毫秒之间"
            ));
        }
        Ok(())
    }
}

#[path = "ui_datetime.rs"]
mod ui_datetime;
pub use ui_datetime::DatetimeSettings;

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
    /// 流水线模块入口显隐；容器级 `default` 保证旧文件缺字段时为 false（默认不显示）。
    pub show_pipeline_entry: bool,
    /// 发送到重放后自动跳转并定位条目；容器级 `default` 保证旧文件缺字段时为 false。
    pub repeater_auto_jump: bool,
    /// 新手引导是否已完成；容器级 `default` 保证旧文件缺字段时为 false。
    pub onboarding_completed: bool,
    /// 启动音效（与启动动画互斥）；容器级 `default` 保证旧文件缺字段时为默认关闭。
    pub startup_sound: StartupSoundSettings,
    /// 启动动画（含匹配 BGM 与专属启动成功尾音，与启动音效互斥）；默认开启现代酷炫风。
    pub startup_animation: StartupAnimationSettings,
    /// 界面主题；白名单见 [`SUPPORTED_THEMES`]。容器级 `default` 保证旧文件缺字段时为亮色。
    pub theme: String,
    /// 底部工具栏模块入口组对齐；白名单见 [`SUPPORTED_TOOLBAR_ALIGNMENTS`]。
    /// 容器级 `default` 保证旧文件缺字段时为居中对齐。
    pub toolbar_alignment: String,
    /// 报文语法高亮开关；容器级 `default` 保证旧文件缺字段时为 true（默认开启）。
    pub syntax_highlight: bool,
    /// 列表请求方法高亮开关；容器级 `default` 保证旧文件缺字段时为 true（默认开启）。
    pub method_highlight: bool,
    /// 列表响应状态码高亮开关；容器级 `default` 保证旧文件缺字段时为 true（默认开启）。
    pub status_code_highlight: bool,
    /// 状态栏流量心电图；容器级 `default` 保证旧文件缺字段时默认开启、5 秒采样。
    pub traffic_monitor: TrafficMonitorSettings,
    /// 系统 WebView 原生右键菜单开关；容器级 `default` 保证旧文件缺字段时为 false（默认禁用）。
    pub native_context_menu: bool,
    /// 日期时间显示与导出文件名格式；容器级 `default` 保证旧文件缺字段时为 auto + 中国标准格式。
    pub datetime: DatetimeSettings,
}

impl Default for UiSettings {
    fn default() -> Self {
        Self {
            version: UI_SETTINGS_VERSION,
            language: "zh-CN".to_string(),
            code_font: CodeFontSettings::default(),
            show_session_entry: true,
            show_authz_entry: false,
            show_pipeline_entry: false,
            repeater_auto_jump: false,
            onboarding_completed: false,
            startup_sound: StartupSoundSettings::default(),
            startup_animation: StartupAnimationSettings::default(),
            theme: "light".to_string(),
            toolbar_alignment: "center".to_string(),
            syntax_highlight: true,
            method_highlight: true,
            status_code_highlight: true,
            traffic_monitor: TrafficMonitorSettings::default(),
            native_context_menu: false,
            datetime: DatetimeSettings::default(),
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
        if !SUPPORTED_THEMES.contains(&self.theme.as_str()) {
            return Err(format!("不支持的界面主题: {}", self.theme));
        }
        if !SUPPORTED_TOOLBAR_ALIGNMENTS.contains(&self.toolbar_alignment.as_str()) {
            return Err(format!("不支持的底栏对齐方式: {}", self.toolbar_alignment));
        }
        self.code_font.validate()?;
        self.startup_sound.validate()?;
        self.startup_animation.validate()?;
        if self.startup_animation.enabled && self.startup_sound.enabled {
            return Err("启动动画与启动提示音互斥，不能同时开启".to_string());
        }
        self.traffic_monitor.validate()?;
        self.datetime.validate()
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

    /// v1 → v2 迁移：仅当配置仍是旧默认字体栈时替换为新内置默认。
    /// v2 → v3 迁移：旧默认底栏对齐 left 迁移为新默认 center（v2 整份落盘，
    /// 无法区分显式选左与旧默认，按旧默认处理，用户可再改回）。
    /// 只在加载（ui.yaml）与设置包导入时调用；`replace` 不迁移，
    /// 保证 v3 下用户显式选回旧字体/左对齐不被改回。
    pub fn migrate_legacy(mut self) -> Self {
        if self.version < 2 && self.code_font.family.trim() == LEGACY_DEFAULT_CODE_FONT_FAMILY {
            self.code_font.family = DEFAULT_CODE_FONT_FAMILY.to_string();
        }
        if self.version < 3 && self.toolbar_alignment == "left" {
            self.toolbar_alignment = "center".to_string();
        }
        if self.version < 4 && self.startup_animation.enabled && self.startup_sound.enabled {
            self.startup_sound.enabled = false;
        }
        self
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
            Some(settings) => match settings.migrate_legacy().normalized() {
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
#[path = "ui_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "ui_traffic_monitor_tests.rs"]
mod traffic_monitor_tests;

#[cfg(test)]
#[path = "ui_startup_animation_tests.rs"]
mod startup_animation_tests;
