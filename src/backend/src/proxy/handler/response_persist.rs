//! 响应入库与事件发射（从 response_flow 拆出控制文件行数）。

use std::sync::Arc;

use hudsucker::hyper::StatusCode;
use tracing::warn;

use crate::db::ResponseInsert;
use crate::dto::ResponseDto;
use crate::events;
use crate::proxy::meta::{headers_to_map, non_empty, now};

use super::super::{plugin_bridge, traffic_bridge};
use super::types::{CaptureState, Pending};

pub(super) fn persist_and_emit(
    state: &CaptureState,
    pending: &Pending,
    status: &StatusCode,
    header_map: &hudsucker::hyper::HeaderMap,
    collected: &[u8],
    view_body: Option<&[u8]>,
) {
    if pending.request_id == 0 {
        return;
    }
    let headers = headers_to_map(header_map);
    let persisted_body: &[u8] = view_body.unwrap_or(collected);
    let size = persisted_body.len() as i64;
    let status_code = i64::from(status.as_u16());
    let status_text = status
        .canonical_reason()
        .map(|reason| format!("{} {}", status.as_u16(), reason))
        .unwrap_or_else(|| status.as_u16().to_string());
    let content_type = non_empty(crate::utils::http_decode::header_value(
        &headers,
        "content-type",
    ));
    let duration = pending.start.elapsed().as_millis() as i64;
    let timestamp = now();
    let request_id = pending.request_id;
    // 自动化越权测试钩子：快检门控（开关/会话/Scope/去重）后异步执行，不阻塞代理链路
    if let Some(authz) = &state.authz {
        crate::authz::auto::on_proxied_response(
            authz,
            request_id,
            &pending.request_dto.url,
            pending.request_dto.note.as_deref(),
            status_code,
            &headers,
            collected,
        );
    }
    let promote_logger = traffic_bridge::should_promote(
        pending.traffic_pending.as_ref(),
        status_code,
        content_type.as_deref(),
        &headers,
        persisted_body,
    );
    let data = ResponseInsert {
        request_id,
        status_code,
        status: status_text.clone(),
        headers: headers.clone(),
        body: persisted_body.to_vec(),
        content_type: content_type.clone(),
        size,
        duration,
        timestamp: timestamp.clone(),
        promote_logger,
    };
    let db = state.db.clone();
    let emit = Arc::clone(&state.emit);
    let promoted_dto = pending.request_dto.clone();
    let response_view = plugin_bridge::response_hook(
        status.as_u16(),
        &headers,
        persisted_body,
        content_type.clone().unwrap_or_default(),
    );
    plugin_bridge::spawn_annotate_response(
        &state.plugins,
        &state.db,
        &state.emit,
        request_id,
        pending.request_view.clone(),
        response_view,
    );
    tokio::spawn(async move {
        match db.insert_response(data).await {
            Ok(response_id) => {
                if promote_logger {
                    let promoted = traffic_bridge::promoted_dto(&promoted_dto, status_code, size);
                    if let Ok(payload) = serde_json::to_value(&promoted) {
                        emit(events::TRAFFIC_ENTRY_PROMOTED, payload);
                    }
                }
                let dto = ResponseDto {
                    id: response_id,
                    request_id,
                    status_code,
                    status: status_text,
                    headers,
                    body: String::new(),
                    content_type: content_type.unwrap_or_default(),
                    size,
                    duration,
                    timestamp: timestamp.clone(),
                    created_at: timestamp.clone(),
                    updated_at: timestamp,
                };
                if let Ok(payload) = serde_json::to_value(&dto) {
                    emit(events::RESPONSE_CAPTURED, payload);
                }
            }
            Err(error) => warn!(%error, "failed to persist proxied response"),
        }
    });
}
