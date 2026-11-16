use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::DateTime;
use serde::{Deserialize, Serialize};

use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

use super::layout::{default_temp_dir, validate_template, DEFAULT_TEMP_NAME_TEMPLATE};

pub const SETTINGS_VERSION: u32 = 1;
pub const DEFAULT_AUTOSAVE_SECONDS: u64 = 60;
pub const DEFAULT_BACKUP_INTERVAL_SECONDS: u64 = 900;
pub const MIN_BACKUP_INTERVAL_SECONDS: u64 = 60;
pub const MAX_BACKUP_INTERVAL_SECONDS: u64 = 5400;
pub const DEFAULT_RECENT_DISPLAY_LIMIT: usize = 9;
const MIN_AUTOSAVE_SECONDS: u64 = 5;
const MAX_AUTOSAVE_SECONDS: u64 = 600;
const MIN_RECENT_DISPLAY_LIMIT: usize = 1;
const MAX_RECENT_PROJECTS: usize = 50;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectUserSettings {
    #[serde(default = "settings_version")]
    pub version: u32,
    #[serde(default)]
    pub temporary_project_dir: String,
    #[serde(default = "default_template")]
    pub temporary_project_name_template: String,
    #[serde(default = "default_autosave")]
    pub autosave_interval_seconds: u64,
    #[serde(default = "default_backup_enabled")]
    pub backup_enabled: bool,
    #[serde(default = "default_backup_interval")]
    pub backup_interval_seconds: u64,
    #[serde(default)]
    pub legacy_database_imported: bool,
    #[serde(default)]
    pub recent_projects: Vec<RecentProject>,
    #[serde(default = "default_recent_display_limit")]
    pub recent_projects_display_limit: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentProject {
    pub path: String,
    pub name: String,
    #[serde(default)]
    pub temporary: bool,
    pub last_opened_at: String,
}

impl Default for ProjectUserSettings {
    fn default() -> Self {
        Self {
            version: SETTINGS_VERSION,
            temporary_project_dir: String::new(),
            temporary_project_name_template: DEFAULT_TEMP_NAME_TEMPLATE.to_string(),
            autosave_interval_seconds: DEFAULT_AUTOSAVE_SECONDS,
            backup_enabled: true,
            backup_interval_seconds: DEFAULT_BACKUP_INTERVAL_SECONDS,
            legacy_database_imported: false,
            recent_projects: Vec::new(),
            recent_projects_display_limit: DEFAULT_RECENT_DISPLAY_LIMIT,
        }
    }
}

impl ProjectUserSettings {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != SETTINGS_VERSION {
            return Err(format!("不支持的工程设置版本: {}", self.version));
        }
        if !self.temporary_project_dir.trim().is_empty()
            && !Path::new(self.temporary_project_dir.trim()).is_absolute()
        {
            return Err("临时工程目录必须是绝对路径".to_string());
        }
        validate_template(&self.temporary_project_name_template)?;
        if !(MIN_AUTOSAVE_SECONDS..=MAX_AUTOSAVE_SECONDS).contains(&self.autosave_interval_seconds)
        {
            return Err(format!(
                "自动保存间隔必须在 {MIN_AUTOSAVE_SECONDS}-{MAX_AUTOSAVE_SECONDS} 秒之间"
            ));
        }
        if !(MIN_BACKUP_INTERVAL_SECONDS..=MAX_BACKUP_INTERVAL_SECONDS)
            .contains(&self.backup_interval_seconds)
        {
            return Err(format!(
                "自动备份间隔必须在 {MIN_BACKUP_INTERVAL_SECONDS}-{MAX_BACKUP_INTERVAL_SECONDS} 秒之间"
            ));
        }
        if self.recent_projects.len() > MAX_RECENT_PROJECTS {
            return Err(format!("最近工程最多 {MAX_RECENT_PROJECTS} 条"));
        }
        if !(MIN_RECENT_DISPLAY_LIMIT..=MAX_RECENT_PROJECTS)
            .contains(&self.recent_projects_display_limit)
        {
            return Err(format!(
                "最近工程显示数量必须在 {MIN_RECENT_DISPLAY_LIMIT}-{MAX_RECENT_PROJECTS} 之间"
            ));
        }
        for recent in &self.recent_projects {
            if recent.path.trim().is_empty() || recent.name.trim().is_empty() {
                return Err("最近工程记录缺少路径或名称".to_string());
            }
            DateTime::parse_from_rfc3339(&recent.last_opened_at)
                .map_err(|error| format!("最近工程时间无效: {error}"))?;
        }
        Ok(())
    }

    pub fn effective_temp_dir(&self, home: &Path) -> PathBuf {
        if self.temporary_project_dir.trim().is_empty() {
            default_temp_dir(home)
        } else {
            PathBuf::from(self.temporary_project_dir.trim())
        }
    }

    pub fn effective_template(&self) -> &str {
        if validate_template(&self.temporary_project_name_template).is_ok() {
            &self.temporary_project_name_template
        } else {
            DEFAULT_TEMP_NAME_TEMPLATE
        }
    }

    pub fn add_recent(&mut self, recent: RecentProject) {
        self.recent_projects.retain(|item| item.path != recent.path);
        self.recent_projects.insert(0, recent);
        self.recent_projects.truncate(MAX_RECENT_PROJECTS);
    }
}

pub struct ProjectSettingsStore {
    path: PathBuf,
    state: Mutex<ProjectUserSettings>,
    warning: Mutex<Option<String>>,
}

impl ProjectSettingsStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let (settings, warning) = load_settings(&path);
        Self {
            path,
            state: Mutex::new(settings),
            warning: Mutex::new(warning),
        }
    }

    pub fn snapshot(&self) -> ProjectUserSettings {
        self.lock().clone()
    }

    pub fn effective_temp_dir(&self, home: &Path) -> PathBuf {
        self.snapshot().effective_temp_dir(home)
    }

    pub fn warning(&self) -> Option<String> {
        self.warning
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub fn replace(&self, settings: ProjectUserSettings) -> Result<(), String> {
        settings.validate()?;
        write_yaml_atomic(&self.path, &settings)
            .map_err(|error| format!("保存工程设置失败: {error}"))?;
        *self.lock() = settings;
        *self
            .warning
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
        Ok(())
    }

    pub fn update<F>(&self, change: F) -> Result<ProjectUserSettings, String>
    where
        F: FnOnce(&mut ProjectUserSettings),
    {
        let mut guard = self.lock();
        let mut candidate = guard.clone();
        change(&mut candidate);
        candidate.version = SETTINGS_VERSION;
        candidate.validate()?;
        write_yaml_atomic(&self.path, &candidate)
            .map_err(|error| format!("保存工程设置失败: {error}"))?;
        *guard = candidate.clone();
        Ok(candidate)
    }

    pub fn add_recent(&self, recent: RecentProject) -> Result<ProjectUserSettings, String> {
        self.update(|settings| settings.add_recent(recent))
    }

    pub fn clear_recent(&self) -> Result<ProjectUserSettings, String> {
        self.update(|settings| settings.recent_projects.clear())
    }

    pub fn mark_legacy_imported(&self) -> Result<ProjectUserSettings, String> {
        self.update(|settings| settings.legacy_database_imported = true)
    }

    fn lock(&self) -> MutexGuard<'_, ProjectUserSettings> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn load_settings(path: &Path) -> (ProjectUserSettings, Option<String>) {
    match read_yaml_file::<ProjectUserSettings>(path, MAX_CONFIG_BYTES) {
        Ok(Some(settings)) => match settings.validate() {
            Ok(()) => (settings, None),
            Err(error) => (
                ProjectUserSettings::default(),
                Some(format!("工程设置无效，已回退默认: {error}")),
            ),
        },
        Ok(None) => (ProjectUserSettings::default(), None),
        Err(error) => (
            ProjectUserSettings::default(),
            Some(format!("读取工程设置失败，已回退默认: {error}")),
        ),
    }
}

fn settings_version() -> u32 {
    SETTINGS_VERSION
}

fn default_template() -> String {
    DEFAULT_TEMP_NAME_TEMPLATE.to_string()
}

fn default_autosave() -> u64 {
    DEFAULT_AUTOSAVE_SECONDS
}

fn default_backup_enabled() -> bool {
    true
}

fn default_backup_interval() -> u64 {
    DEFAULT_BACKUP_INTERVAL_SECONDS
}

fn default_recent_display_limit() -> usize {
    DEFAULT_RECENT_DISPLAY_LIMIT
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_round_trip_and_recent_cap() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("projects.yaml");
        let store = ProjectSettingsStore::load(path.clone());
        assert_eq!(store.snapshot(), ProjectUserSettings::default());
        assert_eq!(
            store.snapshot().recent_projects_display_limit,
            DEFAULT_RECENT_DISPLAY_LIMIT
        );

        for index in 0..55 {
            store
                .add_recent(RecentProject {
                    path: format!("/tmp/project-{index}.ddproj"),
                    name: format!("project-{index}"),
                    temporary: false,
                    last_opened_at: "2026-11-14T16:07:12+08:00".to_string(),
                })
                .unwrap();
        }
        let mut settings = store.snapshot();
        settings.recent_projects_display_limit = 12;
        store.replace(settings.clone()).unwrap();

        let reloaded = ProjectSettingsStore::load(path);
        let settings = reloaded.snapshot();
        assert_eq!(settings.recent_projects.len(), 50);
        assert_eq!(settings.recent_projects[0].name, "project-54");
        assert_eq!(settings.recent_projects_display_limit, 12);
    }

    #[test]
    fn rejects_invalid_recent_display_limit() {
        let settings = ProjectUserSettings {
            recent_projects_display_limit: 0,
            ..ProjectUserSettings::default()
        };
        assert!(settings.validate().is_err());

        let settings = ProjectUserSettings {
            recent_projects_display_limit: 51,
            ..ProjectUserSettings::default()
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_invalid_directory_and_template() {
        let settings = ProjectUserSettings {
            temporary_project_dir: "relative".to_string(),
            ..ProjectUserSettings::default()
        };
        assert!(settings.validate().is_err());

        let settings = ProjectUserSettings {
            temporary_project_name_template: "%Q".to_string(),
            ..ProjectUserSettings::default()
        };
        assert!(settings.validate().is_err());

        let settings = ProjectUserSettings {
            autosave_interval_seconds: 1,
            ..ProjectUserSettings::default()
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn default_dir_uses_home() {
        let settings = ProjectUserSettings::default();
        let dir = settings.effective_temp_dir(Path::new("/home/demo"));
        assert_eq!(dir, Path::new("/home/demo/.dingdong/projects"));
    }

    #[test]
    fn backup_defaults_and_interval_bounds() {
        let settings = ProjectUserSettings::default();
        assert!(settings.backup_enabled);
        assert_eq!(
            settings.backup_interval_seconds,
            DEFAULT_BACKUP_INTERVAL_SECONDS
        );
        assert!(settings.validate().is_ok());

        let below = ProjectUserSettings {
            backup_interval_seconds: MIN_BACKUP_INTERVAL_SECONDS - 1,
            ..ProjectUserSettings::default()
        };
        assert!(below.validate().is_err());

        let above = ProjectUserSettings {
            backup_interval_seconds: MAX_BACKUP_INTERVAL_SECONDS + 1,
            ..ProjectUserSettings::default()
        };
        assert!(above.validate().is_err());
    }

    #[test]
    fn missing_backup_fields_fall_back_to_defaults() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("projects.yaml");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, "recentProjectsDisplayLimit: 5\n").unwrap();

        let settings = ProjectSettingsStore::load(path).snapshot();
        assert!(settings.backup_enabled);
        assert_eq!(
            settings.backup_interval_seconds,
            DEFAULT_BACKUP_INTERVAL_SECONDS
        );
        assert_eq!(settings.recent_projects_display_limit, 5);
    }
}
