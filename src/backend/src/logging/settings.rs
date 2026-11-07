use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::{Local, TimeZone};
use serde::{Deserialize, Serialize};

pub const CONFIG_VERSION: u32 = 1;
pub const DEFAULT_DB_LIMIT: i64 = 640_000;
pub const DEFAULT_TIME_FORMAT: &str = "%Y-%m-%d %H:%M:%S.%.5f";
pub const DEFAULT_FILE_PREFIX: &str = "dingdong";
pub const DEFAULT_FILE_DATE_FORMAT: &str = "%Y-%m-%d";
pub const MIN_DB_LIMIT: i64 = 1_000;
pub const MAX_DB_LIMIT: i64 = 10_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Rotation {
    None,
    #[default]
    Daily,
    Hourly,
}

impl Rotation {
    pub fn as_str(&self) -> &'static str {
        match self {
            Rotation::None => "none",
            Rotation::Daily => "daily",
            Rotation::Hourly => "hourly",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "none" => Some(Rotation::None),
            "daily" => Some(Rotation::Daily),
            "hourly" => Some(Rotation::Hourly),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogSettings {
    #[serde(default = "config_version")]
    pub version: u32,
    #[serde(default)]
    pub file_enabled: bool,
    #[serde(default)]
    pub file_dir: String,
    #[serde(default = "default_file_prefix")]
    pub file_prefix: String,
    #[serde(default = "default_file_date_format")]
    pub file_date_format: String,
    #[serde(default)]
    pub file_rotation: Rotation,
    #[serde(default = "default_time_format")]
    pub time_format: String,
    #[serde(default = "default_db_limit")]
    pub db_limit: i64,
}

impl Default for LogSettings {
    fn default() -> Self {
        Self {
            version: CONFIG_VERSION,
            file_enabled: false,
            file_dir: String::new(),
            file_prefix: default_file_prefix(),
            file_date_format: default_file_date_format(),
            file_rotation: Rotation::default(),
            time_format: default_time_format(),
            db_limit: default_db_limit(),
        }
    }
}

pub struct LogConfigStore {
    path: PathBuf,
    config: Mutex<LogSettings>,
}

impl LogConfigStore {
    pub fn load(path: PathBuf) -> Self {
        let config = load_config(&path);
        Self {
            path,
            config: Mutex::new(config),
        }
    }

    pub fn snapshot(&self) -> LogSettings {
        self.lock().clone()
    }

    pub fn replace(&self, settings: LogSettings) -> Result<(), String> {
        validate_settings(&settings)?;
        let serialized = serde_json::to_vec_pretty(&settings)
            .map_err(|error| format!("序列化日志配置失败: {error}"))?;
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("创建配置目录 {} 失败: {error}", parent.display()))?;
        }
        let temporary = self.path.with_extension("json.tmp");
        fs::write(&temporary, serialized)
            .map_err(|error| format!("写入配置文件 {} 失败: {error}", temporary.display()))?;
        fs::rename(&temporary, &self.path)
            .map_err(|error| format!("保存配置文件 {} 失败: {error}", self.path.display()))?;
        *self.lock() = settings;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, LogSettings> {
        self.config
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub fn validate_settings(settings: &LogSettings) -> Result<(), String> {
    if !(MIN_DB_LIMIT..=MAX_DB_LIMIT).contains(&settings.db_limit) {
        return Err(format!(
            "数据库日志条数上限必须在 {MIN_DB_LIMIT}-{MAX_DB_LIMIT} 之间: {}",
            settings.db_limit
        ));
    }
    if settings.file_enabled {
        if settings.file_dir.trim().is_empty() {
            return Err("启用文件日志时必须指定日志目录".to_string());
        }
        if !Path::new(settings.file_dir.trim()).is_absolute() {
            return Err("日志目录必须是绝对路径".to_string());
        }
    }
    let prefix = settings.file_prefix.trim();
    if prefix.is_empty() || prefix.contains(['/', '\\']) {
        return Err("日志文件名前缀不能为空且不能包含路径分隔符".to_string());
    }
    validate_format(&settings.time_format, "日志时间格式")?;
    validate_format(&settings.file_date_format, "文件名日期格式")?;
    Ok(())
}

pub fn format_log_time(ts_ms: i64, fmt: &str) -> String {
    let Some(datetime) = Local.timestamp_millis_opt(ts_ms).single() else {
        return format!("{ts_ms}");
    };
    if let Some(index) = fmt.find("%.5f") {
        let micros = datetime.timestamp_subsec_micros();
        let head = render_format(&datetime, &fmt[..index]);
        let tail = render_format(&datetime, &fmt[index + 4..]);
        if let (Some(head), Some(tail)) = (head, tail) {
            return format!("{head}{:05}{tail}", micros / 10);
        }
        return datetime.to_rfc3339();
    }
    render_format(&datetime, fmt).unwrap_or_else(|| datetime.to_rfc3339())
}

fn render_format(datetime: &chrono::DateTime<Local>, fmt: &str) -> Option<String> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        datetime.format(fmt).to_string()
    }))
    .ok()
}

fn validate_format(fmt: &str, label: &str) -> Result<(), String> {
    if fmt.trim().is_empty() {
        return Err(format!("{label}不能为空"));
    }
    let now = Local::now();
    let normalized = fmt.replace("%.5f", "%.6f");
    let Some(rendered) = render_format(&now, &normalized) else {
        return Err(format!("{label}无效: {fmt}"));
    };
    let mut chars = rendered.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '%'
            && chars
                .peek()
                .map(|next| next.is_ascii_alphabetic())
                .unwrap_or(false)
        {
            return Err(format!("{label}包含无效的格式符: {fmt}"));
        }
    }
    Ok(())
}

fn load_config(path: &Path) -> LogSettings {
    let Ok(bytes) = fs::read(path) else {
        return LogSettings::default();
    };
    let Ok(config) = serde_json::from_slice::<LogSettings>(&bytes) else {
        return LogSettings::default();
    };
    if config.version != CONFIG_VERSION {
        return LogSettings::default();
    }
    config
}

fn config_version() -> u32 {
    CONFIG_VERSION
}

fn default_file_prefix() -> String {
    DEFAULT_FILE_PREFIX.to_string()
}

fn default_file_date_format() -> String {
    DEFAULT_FILE_DATE_FORMAT.to_string()
}

fn default_time_format() -> String {
    DEFAULT_TIME_FORMAT.to_string()
}

fn default_db_limit() -> i64 {
    DEFAULT_DB_LIMIT
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_match_spec() {
        let settings = LogSettings::default();
        assert!(!settings.file_enabled);
        assert_eq!(settings.file_prefix, "dingdong");
        assert_eq!(settings.time_format, "%Y-%m-%d %H:%M:%S.%.5f");
        assert_eq!(settings.db_limit, 640_000);
        assert_eq!(settings.file_rotation, Rotation::Daily);
    }

    #[test]
    fn settings_round_trip_through_store() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("log-settings.json");
        let store = LogConfigStore::load(path.clone());
        assert_eq!(store.snapshot(), LogSettings::default());

        let settings = LogSettings {
            file_enabled: true,
            file_dir: temp.path().to_string_lossy().to_string(),
            db_limit: 100_000,
            ..LogSettings::default()
        };
        store.replace(settings.clone()).unwrap();
        let reloaded = LogConfigStore::load(path);
        assert_eq!(reloaded.snapshot(), settings);
    }

    #[test]
    fn corrupted_config_falls_back_to_default() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("log-settings.json");
        fs::write(&path, b"{not-json").unwrap();
        let store = LogConfigStore::load(path);
        assert_eq!(store.snapshot(), LogSettings::default());
    }

    #[test]
    fn validate_rejects_bad_values() {
        let base = LogSettings::default();
        let mut settings = LogSettings {
            db_limit: 10,
            ..base.clone()
        };
        assert!(validate_settings(&settings).is_err());

        settings = LogSettings {
            file_enabled: true,
            file_dir: String::new(),
            ..base.clone()
        };
        assert!(validate_settings(&settings).is_err());
        settings = LogSettings {
            file_enabled: true,
            file_dir: "relative/dir".to_string(),
            ..base.clone()
        };
        assert!(validate_settings(&settings).is_err());
        settings = LogSettings {
            file_enabled: true,
            file_dir: "/tmp/dingdong-logs".to_string(),
            ..base.clone()
        };
        assert!(validate_settings(&settings).is_ok());

        settings = LogSettings {
            file_prefix: "a/b".to_string(),
            ..base.clone()
        };
        assert!(validate_settings(&settings).is_err());

        settings = LogSettings {
            time_format: "%Q %Y".to_string(),
            ..base
        };
        assert!(validate_settings(&settings).is_err());
    }

    #[test]
    fn format_log_time_expands_custom_fraction() {
        let ts_ms = 1762055400123i64;
        let formatted = format_log_time(ts_ms, "%Y-%m-%d %H:%M:%S.%.5f");
        assert!(formatted.contains('.'), "formatted: {formatted}");
        let fraction = formatted.rsplit('.').next().unwrap();
        assert_eq!(fraction.len(), 5);
        assert!(fraction.chars().all(|ch| ch.is_ascii_digit()));
    }

    #[test]
    fn format_log_time_handles_standard_formats() {
        let ts_ms = 1762055400123i64;
        let millis = format_log_time(ts_ms, "%Y-%m-%d %H:%M:%S%.3f");
        assert!(millis.contains(".123"), "formatted: {millis}");
        assert_eq!(format_log_time(i64::MAX, "%Y").parse::<i64>(), Ok(i64::MAX));
    }
}
