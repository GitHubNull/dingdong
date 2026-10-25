use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub platform: String,
    pub build_type: String,
    pub app_version: String,
    pub memory_usage: String,
    pub runtime: String,
    pub capture_count: u64,
}
