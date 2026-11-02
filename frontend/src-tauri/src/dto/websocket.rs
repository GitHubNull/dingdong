use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsSessionDto {
    pub id: i64,
    pub request_id: Option<i64>,
    pub url: String,
    pub host: String,
    pub path: String,
    pub is_tls: bool,
    pub client_addr: Option<String>,
    pub listen_port: Option<i64>,
    pub status: String,
    pub close_code: Option<i64>,
    pub close_reason: Option<String>,
    pub frame_count_c2s: i64,
    pub frame_count_s2c: i64,
    pub byte_count_c2s: i64,
    pub byte_count_s2c: i64,
    pub started_at: String,
    pub ended_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsFrameDto {
    pub id: i64,
    pub session_id: i64,
    pub direction: String,
    pub frame_type: String,
    pub size: i64,
    pub is_intercepted: bool,
    pub is_modified: bool,
    pub is_dropped: bool,
    pub truncated: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview: Option<String>,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsFrameDetailDto {
    pub id: i64,
    pub session_id: i64,
    pub direction: String,
    pub frame_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub payload_base64: Option<String>,
    pub size: i64,
    pub is_modified: bool,
    pub is_dropped: bool,
    pub truncated: bool,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsFrameFeedRowDto {
    pub id: i64,
    pub session_id: i64,
    pub direction: String,
    pub frame_type: String,
    pub size: i64,
    pub is_intercepted: bool,
    pub is_modified: bool,
    pub is_dropped: bool,
    pub truncated: bool,
    pub timestamp: String,
    pub url: String,
    pub host: String,
    pub is_tls: bool,
    pub listen_port: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsFrameFeedPageDto {
    pub rows: Vec<WsFrameFeedRowDto>,
    pub total: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsStatsDto {
    pub total_frames: i64,
    pub c2s_frames: i64,
    pub s2c_frames: i64,
    pub open_sessions: i64,
    pub total_sessions: i64,
}
