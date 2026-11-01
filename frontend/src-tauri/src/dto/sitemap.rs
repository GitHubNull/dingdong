use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct SiteMapPathDto {
    pub path: String,
    pub request_count: i64,
    pub ok_count: i64,
    pub error_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SiteMapHostDto {
    pub host: String,
    pub is_tls: bool,
    pub port: i64,
    pub request_count: i64,
    pub ok_count: i64,
    pub error_count: i64,
    pub paths: Vec<SiteMapPathDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SiteMapRequestDto {
    pub id: i64,
    pub method: String,
    pub url: String,
    pub path: String,
    pub status_code: i64,
    pub response_length: i64,
    pub content_type: String,
    pub timestamp: String,
}
