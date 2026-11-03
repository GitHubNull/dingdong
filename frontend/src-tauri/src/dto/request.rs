use std::collections::HashMap;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct RequestDto {
    pub id: i64,
    pub project_id: i64,
    pub sequence_number: i64,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub query: String,
    pub headers: HashMap<String, String>,
    pub body: String,
    pub content_type: String,
    pub note: Option<String>,
    pub color: Option<String>,
    pub data_sequence: i64,
    pub port: i64,
    pub listen_port: Option<i64>,
    pub status_code: i64,
    pub date_time: String,
    pub response_length: i64,
    pub has_response: bool,
    pub has_params: bool,
    pub has_body_params: bool,
    pub is_modified: bool,
    pub is_tls: bool,
    pub file_extension: Option<String>,
    pub user_agent: Option<String>,
    pub ip_address: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub page_title: Option<String>,
    pub referrer: Option<String>,
    pub timestamp: String,
    pub created_at: String,
    pub updated_at: String,
    pub source: String,
    pub logger_captured: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ResponseDto {
    pub id: i64,
    pub request_id: i64,
    pub status_code: i64,
    pub status: String,
    pub headers: HashMap<String, String>,
    pub body: String,
    pub content_type: String,
    pub size: i64,
    pub duration: i64,
    pub timestamp: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RequestWithResponse {
    pub request: RequestDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response: Option<ResponseDto>,
    #[serde(
        rename = "decodedRequestBodyBase64",
        skip_serializing_if = "Option::is_none"
    )]
    pub decoded_request_body_base64: Option<String>,
    #[serde(
        rename = "decodedResponseBodyBase64",
        skip_serializing_if = "Option::is_none"
    )]
    pub decoded_response_body_base64: Option<String>,
    #[serde(rename = "decodedBy", skip_serializing_if = "Option::is_none")]
    pub decoded_by: Option<Vec<String>>,
}
