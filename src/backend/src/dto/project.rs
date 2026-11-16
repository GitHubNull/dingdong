use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectInfoDto {
    pub id: String,
    pub name: String,
    pub description: String,
    pub client: String,
    pub operator: String,
    pub tags: Vec<String>,
    pub temporary: bool,
    pub path: String,
    pub format_version: u32,
    pub schema_version: u32,
    pub app_version: String,
    pub revision: u64,
    pub start_time: String,
    pub updated_at: String,
    pub last_opened_at: Option<String>,
    pub dirty: bool,
    pub saving: bool,
    pub last_saved_at: Option<String>,
    pub warning: Option<String>,
    pub config_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSettingsDto {
    pub temporary_project_dir: String,
    pub default_temporary_project_dir: String,
    pub effective_temporary_project_dir: String,
    pub temporary_project_name_template: String,
    pub preview_name: String,
    pub autosave_interval_seconds: u64,
    pub backup_enabled: bool,
    pub backup_interval_seconds: u64,
    pub recent_projects: Vec<RecentProjectDto>,
    pub recent_projects_display_limit: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFilePeekDto {
    pub path: String,
    pub name: String,
    pub description: String,
    pub client: String,
    pub operator: String,
    pub tags: Vec<String>,
    pub temporary: bool,
    pub start_time: String,
    pub updated_at: String,
    pub last_opened_at: Option<String>,
    pub revision: u64,
    pub format_version: u32,
    pub schema_version: u32,
    pub app_version: String,
    pub file_size_bytes: Option<u64>,
    pub file_modified_at: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentProjectDto {
    pub path: String,
    pub name: String,
    pub temporary: bool,
    pub last_opened_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSettingsInput {
    #[serde(default)]
    pub temporary_project_dir: Option<String>,
    #[serde(default)]
    pub temporary_project_name_template: Option<String>,
    #[serde(default)]
    pub backup_enabled: Option<bool>,
    #[serde(default)]
    pub backup_interval_seconds: Option<u64>,
    #[serde(default)]
    pub recent_projects_display_limit: Option<usize>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub client: String,
    #[serde(default)]
    pub operator: String,
    pub path: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveProjectAsInput {
    pub path: String,
}
