use std::collections::HashMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: i64,
    pub method: String,
    pub url: String,
    pub protocol: String,
    pub host: String,
    pub target_port: u16,
    pub path: String,
    pub query: String,
    pub request_headers: HashMap<String, String>,
    pub response_headers: HashMap<String, String>,
    pub request_body: String,
    pub response_body: Option<String>,
    pub status_code: i64,
    pub has_response: bool,
    pub mime: String,
    pub file_extension: String,
    pub has_url_params: bool,
    pub has_body_params: bool,
    pub note: String,
    pub color: String,
    pub listener_port: Option<u16>,
    pub timestamp: String,
    pub duration_ms: i64,
    pub in_scope: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptItemError {
    pub id: i64,
    pub error: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptRunResult {
    pub matched_ids: Vec<i64>,
    pub errors: Vec<ScriptItemError>,
}
