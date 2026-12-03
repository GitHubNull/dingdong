use std::fs;
use std::path::{Path, PathBuf};

use chrono::format::{Item, StrftimeItems};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};

use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

use super::format::FILE_EXTENSION;

pub const DEFAULT_TEMP_NAME_TEMPLATE: &str = "%Y-%m%d-%H%M%S";
pub const DEFAULT_TEMP_DIR: &str = ".dingdong/projects";
pub const WORK_DIR: &str = "projects/work";
pub const SESSION_FILE: &str = "session.yaml";
const MAX_TEMPLATE_BYTES: usize = 128;
const MAX_RENDERED_NAME_BYTES: usize = 200;
const MAX_COLLISION_SUFFIX: u32 = 10_000;
const WINDOWS_RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionFile {
    pub version: u32,
    pub project_path: String,
    pub temporary: bool,
    pub started_at: String,
    #[serde(default)]
    pub last_saved_at: Option<String>,
    #[serde(default)]
    pub last_saved_mtime_ms: Option<u64>,
}

impl SessionFile {
    pub fn new(project_path: &Path, temporary: bool, started_at: String) -> Self {
        Self {
            version: 1,
            project_path: project_path.display().to_string(),
            temporary,
            started_at,
            last_saved_at: None,
            last_saved_mtime_ms: None,
        }
    }
}

pub fn default_temp_dir(home: &Path) -> PathBuf {
    home.join(DEFAULT_TEMP_DIR)
}

pub fn fallback_temp_dir(app_data: &Path) -> PathBuf {
    app_data.join("projects")
}

pub fn work_root(app_data: &Path) -> PathBuf {
    app_data.join(WORK_DIR)
}

pub fn work_dir(app_data: &Path, id: &str) -> PathBuf {
    work_root(app_data).join(id)
}

pub fn session_path(work_dir: &Path) -> PathBuf {
    work_dir.join(SESSION_FILE)
}

pub fn load_session(work_dir: &Path) -> Result<Option<SessionFile>, String> {
    read_yaml_file(&session_path(work_dir), MAX_CONFIG_BYTES)
}

pub fn write_session(work_dir: &Path, session: &SessionFile) -> Result<(), String> {
    write_yaml_atomic(&session_path(work_dir), session)
}

pub fn validate_template(template: &str) -> Result<(), String> {
    if template.trim().is_empty() {
        return Err("临时工程文件名模板不能为空".to_string());
    }
    if template.len() > MAX_TEMPLATE_BYTES {
        return Err(format!("文件名模板超过 {MAX_TEMPLATE_BYTES} 字节"));
    }
    if template.chars().any(|ch| {
        matches!(
            ch,
            '/' | '\\' | '<' | '>' | ':' | '"' | '|' | '?' | '*' | '\0'
        )
    }) {
        return Err("文件名模板不能包含路径分隔符或非法字符".to_string());
    }
    let mut has_error = false;
    for item in StrftimeItems::new(template) {
        if matches!(item, Item::Error) {
            has_error = true;
            break;
        }
    }
    if has_error {
        return Err(format!("文件名模板包含无效的格式符: {template}"));
    }
    Ok(())
}

pub fn render_temp_project_name(template: &str, now: DateTime<Local>) -> Result<String, String> {
    validate_template(template)?;
    let rendered = now.format(template).to_string();
    let rendered = rendered
        .strip_suffix(".ddproj")
        .or_else(|| rendered.strip_suffix(".DDPROJ"))
        .unwrap_or(&rendered)
        .to_string();
    validate_rendered_name(&rendered)?;
    Ok(rendered)
}

pub fn temp_project_file_name(template: &str, now: DateTime<Local>) -> Result<String, String> {
    Ok(format!(
        "{}.{}",
        render_temp_project_name(template, now)?,
        FILE_EXTENSION
    ))
}

pub fn unique_temp_project_path(
    directory: &Path,
    template: &str,
    now: DateTime<Local>,
) -> Result<PathBuf, String> {
    let base = render_temp_project_name(template, now)?;
    for suffix in 0..=MAX_COLLISION_SUFFIX {
        let name = if suffix == 0 {
            format!("{base}.{FILE_EXTENSION}")
        } else {
            format!("{base}-{suffix}.{FILE_EXTENSION}")
        };
        let candidate = directory.join(name);
        if !candidate.exists() {
            return Ok(candidate);
        }
    }
    Err("临时工程文件名冲突过多".to_string())
}

fn validate_rendered_name(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("文件名模板渲染结果为空".to_string());
    }
    if name.len() > MAX_RENDERED_NAME_BYTES {
        return Err(format!("文件名长度超过 {MAX_RENDERED_NAME_BYTES} 字节"));
    }
    if name == "." || name == ".." {
        return Err("文件名模板渲染结果无效".to_string());
    }
    if name.chars().any(|ch| {
        matches!(
            ch,
            '/' | '\\' | '<' | '>' | ':' | '"' | '|' | '?' | '*' | '\0'
        )
    }) {
        return Err("文件名模板渲染结果包含非法字符".to_string());
    }
    if name.ends_with(' ') || name.ends_with('.') {
        return Err("文件名不能以空格或点结尾".to_string());
    }
    let stem = name.split('.').next().unwrap_or(name).to_ascii_uppercase();
    if WINDOWS_RESERVED.contains(&stem.as_str()) {
        return Err(format!("文件名不能使用系统保留名: {name}"));
    }
    Ok(())
}

pub fn ensure_private_dir(path: &Path) -> Result<(), String> {
    fs::create_dir_all(path)
        .map_err(|error| format!("创建目录 {} 失败: {error}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o700))
            .map_err(|error| format!("设置目录权限 {} 失败: {error}", path.display()))?;
    }
    Ok(())
}

pub fn set_private_file(path: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))
            .map_err(|error| format!("设置文件权限 {} 失败: {error}", path.display()))?;
    }
    #[cfg(windows)]
    let _ = path;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn now() -> DateTime<Local> {
        Local
            .with_ymd_and_hms(2026, 11, 14, 16, 7, 12)
            .single()
            .unwrap()
    }

    #[test]
    fn default_template_uses_local_time() {
        let name = temp_project_file_name(DEFAULT_TEMP_NAME_TEMPLATE, now()).unwrap();
        assert_eq!(name, "2026-1114-160712.ddproj");
    }

    #[test]
    fn accepts_custom_templates_and_strips_extension() {
        let name = render_temp_project_name("dingdong-%Y%m%d-%H%M%S", now()).unwrap();
        assert_eq!(name, "dingdong-20261114-160712");
        let name = render_temp_project_name("case-%Y.ddproj", now()).unwrap();
        assert_eq!(name, "case-2026");
    }

    #[test]
    fn rejects_invalid_templates_and_rendered_names() {
        assert!(validate_template("%Q").is_err());
        assert!(validate_template("a/b-%Y").is_err());
        assert!(validate_template("  ").is_err());
        assert!(render_temp_project_name("CON", now()).is_err());
        assert!(render_temp_project_name("dot.", now()).is_err());
    }

    #[test]
    fn collision_appends_suffix() {
        let temp = tempfile::tempdir().unwrap();
        let first =
            unique_temp_project_path(temp.path(), DEFAULT_TEMP_NAME_TEMPLATE, now()).unwrap();
        fs::write(&first, b"x").unwrap();
        let second =
            unique_temp_project_path(temp.path(), DEFAULT_TEMP_NAME_TEMPLATE, now()).unwrap();
        assert_ne!(first, second);
        assert!(second.file_name().unwrap().to_string_lossy().contains("-1"));
    }
}
