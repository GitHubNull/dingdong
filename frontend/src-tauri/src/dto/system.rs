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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Statistics {
    pub total_requests: i64,
    pub proxy_running: bool,
    pub proxy_port: u16,
    pub success_rate: f64,
    pub avg_response_time: f64,
    pub total_bytes: i64,
    pub memory_usage: i64,
}
