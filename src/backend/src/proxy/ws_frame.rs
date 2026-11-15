use std::collections::HashMap;
use std::sync::Arc;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hudsucker::tokio_tungstenite::tungstenite::protocol::CloseFrame;
use hudsucker::tokio_tungstenite::tungstenite::{Message, Utf8Bytes};
use tracing::warn;

use crate::db::WsFrameInsert;
use crate::dto::WsFrameDto;
use crate::events;
use crate::intercept::{InterceptView, ModifiedFrame};

use super::handler::CaptureState;
use super::meta::now;
use super::ws_session::WsSession;

const MAX_WS_STORE_BYTES: usize = 1024 * 1024;

/// 数据帧入库 + 广播；返回数据库帧 ID（会话未入库时为 None）。
pub async fn capture_frame(
    state: &CaptureState,
    session: &Arc<WsSession>,
    direction: &str,
    frame_type: &str,
    payload: &[u8],
    is_intercepted: bool,
) -> Option<i64> {
    let truncated = payload.len() > MAX_WS_STORE_BYTES;
    let stored: Vec<u8> = if truncated {
        payload[..MAX_WS_STORE_BYTES].to_vec()
    } else {
        payload.to_vec()
    };
    let timestamp = now();
    let frame_id = match state
        .db
        .insert_ws_frame(WsFrameInsert {
            session_id: session.db_id,
            direction: direction.to_string(),
            frame_type: frame_type.to_string(),
            payload: stored,
            size: payload.len() as i64,
            truncated,
            is_intercepted,
            timestamp: timestamp.clone(),
        })
        .await
    {
        Ok(id) => Some(id),
        Err(error) => {
            warn!(%error, "failed to persist websocket frame");
            None
        }
    };
    if session.db_id > 0 {
        let preview = (frame_type == "text").then(|| {
            let mut text = String::from_utf8_lossy(payload).into_owned();
            text.truncate(160);
            text
        });
        let dto = WsFrameDto {
            id: frame_id.unwrap_or(0),
            session_id: session.db_id,
            direction: direction.to_string(),
            frame_type: frame_type.to_string(),
            size: payload.len() as i64,
            is_intercepted,
            is_modified: false,
            is_dropped: false,
            truncated,
            preview,
            timestamp,
        };
        if let Ok(payload) = serde_json::to_value(&dto) {
            (state.emit)(events::WEBSOCKET_FRAME_CAPTURED, payload);
        }
    }
    frame_id
}

/// WS 拦截队列视图：method=WS，binary 帧 body 为 Base64（content_type 标记）。
pub fn build_ws_intercept_view(
    session: &Arc<WsSession>,
    direction: &str,
    frame_type: &str,
    frame_id: Option<i64>,
    payload: &[u8],
    timestamp: &str,
) -> InterceptView {
    let body = if frame_type == "text" {
        String::from_utf8_lossy(payload).into_owned()
    } else {
        STANDARD.encode(payload)
    };
    InterceptView {
        id: String::new(),
        method: "WS".to_string(),
        url: session.url.clone(),
        host: session.host.clone(),
        path: String::new(),
        headers: HashMap::new(),
        body: body.clone(),
        request_body: body,
        content_type: if frame_type == "text" {
            "text/plain".to_string()
        } else {
            "application/octet-stream".to_string()
        },
        kind: "websocket".to_string(),
        direction: Some(direction.to_string()),
        frame_type: Some(frame_type.to_string()),
        session_id: Some(session.db_id),
        frame_id,
        timestamp: timestamp.to_string(),
        date_time: timestamp.to_string(),
        is_modified: false,
        is_modified_camel: false,
        intercepted: true,
        target_port: if session.is_tls { 443 } else { 80 },
        has_params: false,
        has_params_camel: false,
        is_tls: session.is_tls,
        data_sequence: 0,
        status_code: 0,
        response_status: String::new(),
        response_headers: HashMap::new(),
        response_body: String::new(),
        response_content_type: String::new(),
        response_length: 0,
        duration: 0,
        modified_request: None,
        modified_response: None,
        decoded_body_base64: None,
        decoded_by: Vec::new(),
        body_decoded: false,
    }
}

/// 应用帧修改：text 重建 Text 帧，binary 解码 Base64 重建 Binary 帧；返回新帧与新 payload。
pub fn apply_frame_modification(
    message: Message,
    modified: &ModifiedFrame,
) -> (Message, Option<Vec<u8>>) {
    if let Some(text) = &modified.text {
        let bytes = text.as_bytes().to_vec();
        return (Message::Text(Utf8Bytes::from(text.clone())), Some(bytes));
    }
    if let Some(encoded) = &modified.payload_base64 {
        let bytes = STANDARD.decode(encoded).unwrap_or_default();
        return (Message::Binary(bytes.clone().into()), Some(bytes));
    }
    (message, None)
}

pub fn message_payload(message: &Message) -> Vec<u8> {
    match message {
        Message::Text(text) => text.as_bytes().to_vec(),
        Message::Binary(data) => data.to_vec(),
        Message::Ping(payload) | Message::Pong(payload) => payload.to_vec(),
        _ => Vec::new(),
    }
}

pub fn close_frame_parts(frame: Option<&CloseFrame>) -> (Option<u16>, String) {
    frame
        .map(|frame| (Some(u16::from(frame.code)), frame.reason.to_string()))
        .unwrap_or((None, String::new()))
}
