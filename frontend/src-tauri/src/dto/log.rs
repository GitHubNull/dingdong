use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntryDto {
    pub id: i64,
    pub ts_ms: i64,
    pub time: String,
    pub level: String,
    pub target: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogSettingsDto {
    pub file_enabled: bool,
    pub file_dir: String,
    pub file_prefix: String,
    pub file_date_format: String,
    pub file_rotation: String,
    pub time_format: String,
    pub db_limit: i64,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogSettingsInput {
    pub file_enabled: Option<bool>,
    pub file_dir: Option<String>,
    pub file_prefix: Option<String>,
    pub file_date_format: Option<String>,
    pub file_rotation: Option<String>,
    pub time_format: Option<String>,
    pub db_limit: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogRecordingStatusDto {
    pub recording: bool,
    pub started_at_ms: Option<i64>,
    pub duration_minutes: Option<i64>,
    pub remaining_ms: Option<i64>,
    pub dropped: u64,
    pub last_log_id: i64,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogQueryInput {
    pub after_id: Option<i64>,
    pub limit: Option<i64>,
    pub levels: Option<Vec<String>>,
    pub from_ms: Option<i64>,
    pub to_ms: Option<i64>,
    pub query: Option<String>,
    pub case_sensitive: Option<bool>,
    pub use_regex: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogPageDto {
    pub logs: Vec<LogEntryDto>,
    pub last_id: i64,
    pub has_more: bool,
    pub truncated: bool,
}
