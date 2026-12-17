use std::collections::HashMap;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ReplayRecordDto {
    pub id: i64,
    pub seq: i64,
    pub project_id: i64,
    pub original_request_id: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: String,
    pub headers: HashMap<String, String>,
    pub body: String,
    pub replay_count: i64,
    pub concurrency: i64,
    pub delay: i64,
    pub timeout: i64,
    pub executed_at: String,
    pub duration: i64,
    pub status_code: i64,
    pub response_size: i64,
    pub response_body: String,
    pub success: bool,
    pub error_message: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}
