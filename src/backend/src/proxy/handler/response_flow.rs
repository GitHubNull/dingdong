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

use crate::plugin::{HookKind, HookScope, WireHook};

use super::super::plugin_bridge;
use super::{pipeline_bridge, types::CaptureState, types::Pending};
use crate::proxy::meta::{apply_response_modifications, error_response, headers_to_map};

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
    if let Some(plan) = state
        .network_bridge
        .streaming_plan(&pending.request_view.url, response.headers())
    {
        return finish_streaming(state, pending, response, plan).await;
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
    let mut edited = false;
    if let Some(view) = &pipeline_view {
        collected = view.clone();
    }

    let editing = state.intercept.editing();
    if let Some(modifications) = pending.modified_response.as_ref() {
        edited |= apply_response_modifications(
            &mut parts,
            &mut collected,
            modifications,
            editing.update_content_length_on_response,
        );
    }
    match super::response_intercept::apply(&state, &pending, &mut parts, &mut collected).await {
        Ok(changed) => edited |= changed,
        Err(response) => return response,
    }
    if let Some(view) = &pipeline_view {
        if !edited && collected != *view {
            edited = true;
        }
        if !edited {
            // 未编辑：恢复线上字节，后续规则/插件/转发行为与无流水线一致。
            collected = wire_body.clone();
        }
    }
    let wire_baseline = collected.clone();

    let response_in_scope = state.intercept.in_scope(&pending.request_view.url);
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
        }
    }

    // 响应被拦截编辑过：发送前图把明文变回线上格式；历史入库存编辑后的明文。
    // 未编辑但响应规则/PostReceive 在恢复线上字节后又改写了转发正文：旧展示副本已脱节，
    // 历史改存最终转发字节，与无流水线路径一致；仅改头时展示副本仍有效。
    let wire_body_changed = collected != wire_baseline;
    let mut persist_view: Option<Vec<u8>> = None;
    if edited {
        persist_view = Some(collected.clone());
        pipeline_bridge::apply_response_pre_send(&state, &pending, &mut parts, &mut collected)
            .await;
    } else if let Some(view) = pipeline_view {
        if view != collected {
            persist_view = Some(if wire_body_changed {
                collected.clone()
            } else {
                view
            });
        }
    }

    super::response_persist::persist_and_emit(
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
    plan: super::network_bridge::StreamingPlan,
) -> Response<Body> {
    let (mut parts, body) = response.into_parts();
    let status = parts.status;
    let headers = parts.headers.clone();
    let store = plan.store;
    let idle = plan.idle_timeout;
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
            super::response_persist::persist_and_emit(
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

impl<S> Drop for TeeStream<S> {
    fn drop(&mut self) {
        // 客户端提前断开或下游流被丢弃时也要把已收到的片段交给后台入库。
        if let Some(sender) = self.notify.take() {
            let _ = sender.send(std::mem::take(&mut self.buffer));
        }
    }
}
