//! 响应收尾：普通响应全量缓冲后走拦截/插件/入库；
//! 流式响应直通（命中 URL 规则或高级 Scope），存储开关决定流结束后是否入库。

use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};

use futures_util::{Future, Stream};
use http_body_util::{BodyExt, BodyStream};
use hudsucker::hyper::header;
use hudsucker::hyper::{Response, StatusCode};
use hudsucker::Body;
use tokio::sync::oneshot;
use tracing::warn;

use crate::db::ResponseInsert;
use crate::dto::ResponseDto;
use crate::events;
use crate::plugin::{HookKind, HookScope, WireHook};

use super::super::{plugin_bridge, traffic_bridge};
use super::{pipeline_bridge, types::CaptureState, types::Pending};
use crate::proxy::meta::{
    apply_response_modifications, error_response, headers_to_map, non_empty, now,
};

const STREAM_STORE_LIMIT: usize = 32 * 1024 * 1024;

/// 代理转发错误响应（可抑制错误页时返回空响应）。
pub(super) async fn handle_error(
    state: Arc<CaptureState>,
    err: hyper_util::client::legacy::Error,
) -> Response<Body> {
    let detail = crate::utils::error_chain::format_error_chain(&err);
    warn!(error = %detail, "failed to forward proxied request");
    let suppress = state.proxy_auto.snapshot().misc.suppress_error_messages;
    crate::proxy_auto::misc::proxy_error_response(suppress, &detail)
}

/// 响应收尾入口（handler 在认证重试后调用）。
pub async fn finish_response(
    state: Arc<CaptureState>,
    pending: Pending,
    response: Response<Body>,
) -> Response<Body> {
    if let Some(store) = state
        .network_bridge
        .streaming_plan(&pending.request_view.url)
    {
        return finish_streaming(state, pending, response, store).await;
    }
    finish_buffered(state, pending, response).await
}

pub(super) async fn finish_buffered(
    state: Arc<CaptureState>,
    pending: Pending,
    response: Response<Body>,
) -> Response<Body> {
    let (mut parts, body) = response.into_parts();
    let mut collected = match body.collect().await {
        Ok(collected) => collected.to_bytes().to_vec(),
        Err(error) => {
            warn!(%error, "failed to read proxied response body");
            return error_response(StatusCode::BAD_GATEWAY);
        }
    };

    let proxy_auto = state.proxy_auto.snapshot();
    crate::proxy_auto::misc::apply_response_misc(&proxy_auto.misc, &mut parts, &mut collected);

    // 流水线展示链（响应方向：接收后 → 显示前）：换入展示副本供拦截查看/编辑，线上字节留底。
    let pipeline_view = pipeline_bridge::response_display_body(
        &state,
        &pending,
        parts.status.as_u16(),
        &parts.headers,
        &collected,
    )
    .await;
    let wire_body = collected.clone();
    let mut view_edited = false;
    if let Some(view) = &pipeline_view {
        collected = view.clone();
    }

    let editing = state.intercept.editing();
    if let Some(modifications) = pending.modified_response.as_ref() {
        apply_response_modifications(
            &mut parts,
            &mut collected,
            modifications,
            editing.update_content_length_on_response,
        );
        if pipeline_view.is_some() {
            view_edited = true;
        }
    }
    if let Err(response) =
        super::response_intercept::apply(&state, &pending, &mut parts, &mut collected).await
    {
        return response;
    }
    if let Some(view) = &pipeline_view {
        if !view_edited && collected != *view {
            view_edited = true;
        }
        if !view_edited {
            // 未编辑：恢复线上字节，后续规则/插件/转发行为与无流水线一致。
            collected = wire_body.clone();
        }
    }

    let response_in_scope = state.intercept.in_scope(&pending.request_view.url);
    let mut wire_changed = false;
    let mut auto_changed = crate::proxy_auto::http::apply_http_response_rules(
        &proxy_auto.http_rules,
        &mut parts,
        &mut collected,
        response_in_scope,
        proxy_auto.http_only_in_scope,
    );
    if crate::proxy_auto::response_mods::apply_response_mods(
        &proxy_auto.response_mods,
        &mut parts,
        &mut collected,
    ) {
        auto_changed = true;
    }
    if auto_changed {
        crate::proxy::meta::sync_content_length_after_rewrite(&mut parts.headers, collected.len());
        wire_changed = true;
    }

    // request_id=0 为「不入历史」哨兵：不跑 PostReceive/passive、不入库、不发事件。
    if pending.request_id != 0
        && state
            .plugins
            .has_hook(HookKind::PostReceive, Some(HookScope::Proxy))
    {
        let headers_now = headers_to_map(&parts.headers);
        let input = plugin_bridge::response_hook(
            parts.status.as_u16(),
            &headers_now,
            &collected,
            crate::utils::http_decode::header_value(&headers_now, "content-type"),
        );
        let result = state
            .plugins
            .run_response_chain(
                HookKind::PostReceive,
                WireHook::PostReceive,
                Some(HookScope::Proxy),
                pending.request_view.clone(),
                input,
                true,
            )
            .await;
        if result.changed {
            plugin_bridge::apply_response_hook(&mut parts, &mut collected, &result.value);
            wire_changed = true;
        }
    }

    // 编辑过展示副本：发送前图把明文变回线上格式；历史入库存编辑后的明文。
    let mut persist_view: Option<Vec<u8>> = None;
    if view_edited {
        persist_view = Some(collected.clone());
        pipeline_bridge::apply_response_pre_send(&state, &pending, &mut parts, &mut collected)
            .await;
    } else if let Some(view) = pipeline_view {
        if view != collected {
            // 响应规则/PostReceive 在恢复线上字节后又改写了转发字节：旧展示副本已脱节，
            // 历史改存最终转发字节，与无流水线路径一致。
            persist_view = Some(if wire_changed {
                collected.clone()
            } else {
                view
            });
        }
    }

    persist_and_emit(
        &state,
        &pending,
        &parts.status,
        &parts.headers,
        &collected,
        persist_view.as_deref(),
    );
    parts.headers.remove(header::TRANSFER_ENCODING);
    Response::from_parts(parts, Body::from(collected))
}

async fn finish_streaming(
    state: Arc<CaptureState>,
    pending: Pending,
    response: Response<Body>,
    store: bool,
) -> Response<Body> {
    let (mut parts, body) = response.into_parts();
    let status = parts.status;
    let headers = parts.headers.clone();
    let idle = state.network_bridge.open_ended_timeout();
    let (sender, receiver) = oneshot::channel::<Vec<u8>>();
    let stream = BodyStream::new(body);
    let tapped = TeeStream {
        inner: Box::pin(stream),
        buffer: Vec::new(),
        store,
        notify: store.then_some(sender),
        limit: STREAM_STORE_LIMIT,
        idle,
        sleep: idle.map(|duration| Box::pin(tokio::time::sleep(duration))),
    };
    if store {
        let state_for_task = Arc::clone(&state);
        let pending_for_task = pending.clone();
        tokio::spawn(async move {
            let Ok(collected) = receiver.await else {
                return;
            };
            persist_and_emit(
                &state_for_task,
                &pending_for_task,
                &status,
                &headers,
                &collected,
                None,
            );
        });
    }
    parts.headers.remove(header::TRANSFER_ENCODING);
    Response::from_parts(parts, Body::from_stream(tapped))
}

fn persist_and_emit(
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

/// 边转发边聚合（store 时，上限 32 MiB）；按 Open-ended 空闲超时终止流，
/// 流结束/出错/空闲超时都会通知后台入库（store 时）。
struct TeeStream<S> {
    inner: Pin<Box<S>>,
    buffer: Vec<u8>,
    store: bool,
    notify: Option<oneshot::Sender<Vec<u8>>>,
    limit: usize,
    idle: Option<std::time::Duration>,
    sleep: Option<Pin<Box<tokio::time::Sleep>>>,
}

impl<S, E> Stream for TeeStream<S>
where
    S: Stream<Item = Result<hudsucker::hyper::body::Frame<bytes::Bytes>, E>> + Unpin,
{
    type Item = Result<bytes::Bytes, E>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        if let Some(sleep) = self.sleep.as_mut() {
            if sleep.as_mut().poll(cx).is_ready() {
                if let Some(sender) = self.notify.take() {
                    let _ = sender.send(std::mem::take(&mut self.buffer));
                }
                self.sleep = None;
                return Poll::Ready(None);
            }
        }
        match self.inner.as_mut().poll_next(cx) {
            Poll::Ready(Some(Ok(frame))) => {
                let data = frame.into_data().unwrap_or_default();
                if self.store && self.buffer.len() < self.limit {
                    let remaining = self.limit - self.buffer.len();
                    let take = data.len().min(remaining);
                    self.buffer.extend_from_slice(&data[..take]);
                }
                if let Some(duration) = self.idle {
                    self.sleep = Some(Box::pin(tokio::time::sleep(duration)));
                }
                Poll::Ready(Some(Ok(data)))
            }
            Poll::Ready(Some(Err(error))) => {
                if let Some(sender) = self.notify.take() {
                    let _ = sender.send(std::mem::take(&mut self.buffer));
                }
                Poll::Ready(Some(Err(error)))
            }
            Poll::Ready(None) => {
                if let Some(sender) = self.notify.take() {
                    let _ = sender.send(std::mem::take(&mut self.buffer));
                }
                Poll::Ready(None)
            }
            Poll::Pending => Poll::Pending,
        }
    }
}
