use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use chrono::Local;

use crate::logging::settings::{LogSettings, Rotation};

pub struct RollingFileSink;

impl RollingFileSink {
    pub fn write_batch(
        settings: &LogSettings,
        default_dir: &Path,
        lines: &[String],
    ) -> Result<(), String> {
        if lines.is_empty() {
            return Ok(());
        }
        let dir = effective_dir(settings, default_dir);
        fs::create_dir_all(&dir)
            .map_err(|error| format!("创建日志目录 {} 失败: {error}", dir.display()))?;
        let path = dir.join(file_name(settings));
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
            .map_err(|error| format!("打开日志文件 {} 失败: {error}", path.display()))?;
        let mut buffer = String::with_capacity(lines.iter().map(|line| line.len() + 1).sum());
        for line in lines {
            buffer.push_str(line);
            buffer.push('\n');
        }
        file.write_all(buffer.as_bytes())
            .map_err(|error| format!("写入日志文件 {} 失败: {error}", path.display()))
    }
}

pub fn effective_dir(settings: &LogSettings, default_dir: &Path) -> PathBuf {
    if settings.file_dir.trim().is_empty() {
        default_dir.to_path_buf()
    } else {
        PathBuf::from(settings.file_dir.trim())
    }
}

pub fn file_name(settings: &LogSettings) -> String {
    let now = Local::now();
    let prefix = settings.file_prefix.trim();
    match settings.file_rotation {
        Rotation::None => format!("{prefix}.log"),
        Rotation::Daily => format!("{prefix}-{}.log", now.format(&settings.file_date_format)),
        Rotation::Hourly => format!("{prefix}-{}.log", now.format("%Y-%m-%d_%H")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::logging::settings::Rotation;

    fn settings(rotation: Rotation, date_format: &str) -> LogSettings {
        LogSettings {
            file_enabled: true,
            file_dir: String::new(),
            file_prefix: "dingdong".to_string(),
            file_date_format: date_format.to_string(),
            file_rotation: rotation,
            ..LogSettings::default()
        }
    }

    #[test]
    fn file_name_by_rotation() {
        let none = file_name(&settings(Rotation::None, "%Y-%m-%d"));
        assert_eq!(none, "dingdong.log");

        let daily = file_name(&settings(Rotation::Daily, "%Y-%m-%d"));
        assert!(daily.starts_with("dingdong-"), "daily: {daily}");
        assert!(daily.ends_with(".log"), "daily: {daily}");
        assert_eq!(
            daily.len(),
            "dingdong-".len() + 10 + ".log".len(),
            "daily: {daily}"
        );

        let hourly = file_name(&settings(Rotation::Hourly, "%Y-%m-%d"));
        assert!(hourly.contains('_'), "hourly: {hourly}");
    }

    #[test]
    fn write_batch_appends_and_creates_dir() {
        let temp = tempfile::tempdir().unwrap();
        let mut log_settings = settings(Rotation::None, "%Y-%m-%d");
        log_settings.file_dir = temp.path().join("nested").to_string_lossy().to_string();

        let lines = vec!["line one".to_string(), "line two".to_string()];
        RollingFileSink::write_batch(&log_settings, temp.path(), &lines).unwrap();
        RollingFileSink::write_batch(&log_settings, temp.path(), &lines).unwrap();

        let content = fs::read_to_string(temp.path().join("nested").join("dingdong.log")).unwrap();
        assert_eq!(content.matches("line one").count(), 2);
        assert_eq!(content.matches('\n').count(), 4);
    }
}
