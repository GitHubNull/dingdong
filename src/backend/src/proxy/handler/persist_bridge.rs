//! 请求落库与 Pending 构造：正常路径入库并发 captured 事件、起 passive 标注；
//! 「不入历史」（Misc，Burp 完全语义）跳过入库与插件链，仅当请求进过拦截队列时
//! 构造 request_id=0 哨兵 Pending，供响应侧承载 modified_response / 响应拦截裁决。

use std::time::Instant;

use tracing::warn;

use crate::db::RequestInsert;
use crate::dto::RequestDto;
use crate::events;
use crate::intercept::ModifiedResponse;
use crate::traffic::CaptureFilterSnapshot;

use super::super::plugin_bridge;
use super::types::{CaptureState, Pending};
use crate::proxy::meta::request_dto;

#[allow(clippy::too_many_arguments)]
pub async fn persist_request(
    state: &CaptureState,
    data: &RequestInsert,
    started: Instant,
    skip_history: bool,
    modified_response: Option<ModifiedResponse>,
    request_was_intercepted: bool,
    request_was_modified: bool,
    traffic_pending: Option<CaptureFilterSnapshot>,
    client_ip: String,
    listener_port: u16,
) -> Option<Pending> {
    if skip_history {
        // 哨兵 Pending：响应侧照常走 finish_response（Misc 响应侧、响应拦截裁决），
        // 但 persist_and_emit 见 request_id=0 直接返回——不入库、不发事件、
        // 不跑 PostReceive/passive 插件链（Burp「Don't send items to Proxy history」语义）。
        let view = plugin_bridge::request_hook(
            &data.method,
            &data.url,
            &data.headers,
            &data.body,
            data.content_type.clone().unwrap_or_default(),
        );
        return Some(Pending {
            request_id: 0,
            start: started,
            modified_response,
            request_view: view,
            request_dto: request_dto(data, 0, 0),
            traffic_pending: None,
            request_was_intercepted,
            request_was_modified,
            client_ip,
            listener_port,
        });
    }

    match state.db.insert_request(data.clone()).await {
        Ok((request_id, sequence)) => {
            let view = plugin_bridge::request_hook(
                &data.method,
                &data.url,
                &data.headers,
                &data.body,
                data.content_type.clone().unwrap_or_default(),
            );
            plugin_bridge::spawn_annotate_request(
                &state.plugins,
                &state.db,
                &state.emit,
                request_id,
                view.clone(),
            );
            let dto: RequestDto = request_dto(data, request_id, sequence);
            if let Ok(payload) = serde_json::to_value(&dto) {
                (state.emit)(events::REQUEST_CAPTURED, payload);
            }
            Some(Pending {
                request_id,
                start: started,
                modified_response,
                request_view: view,
                request_dto: dto,
                traffic_pending,
                request_was_intercepted,
                request_was_modified,
                client_ip,
                listener_port,
            })
        }
        Err(error) => {
            warn!(%error, "failed to persist proxied request");
            None
        }
    }
}
