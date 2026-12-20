//! 流水线挂点适配：HookMessage 构造与结果回写，保持 handler/response_flow 体量。
//! 语义红线：线上字节与展示字节双轨——「显示前」只产展示副本；「发送前」把
//! （可能被用户编辑过的）展示副本变回线上格式；任一失败 fail-open 不动原文。

use std::collections::HashMap;

use http::{header, Uri};

use super::super::meta::{
    headers_to_map, request_meta, sync_content_length_after_rewrite, RequestMeta,
};
use super::types::{CaptureState, Pending};
use crate::pipeline::{Direction, HookMessage, HookPoint};

fn to_btree(headers: &HashMap<String, String>) -> std::collections::BTreeMap<String, String> {
    headers
        .iter()
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect()
}

/// 将图产出的头映射写回 parts.headers：新增/改值插入，被图删除的头从 parts 移除。
fn sync_headers(
    parts_headers: &mut http::HeaderMap,
    current: &HashMap<String, String>,
    next: &HashMap<String, String>,
) -> bool {
    let mut changed = false;
    for name in current.keys() {
        if next.keys().any(|key| key.eq_ignore_ascii_case(name)) {
            continue;
        }
        if let Ok(header_name) = header::HeaderName::from_bytes(name.as_bytes()) {
            parts_headers.remove(&header_name);
            changed = true;
        }
    }
    for (name, value) in next {
        if current
            .iter()
            .any(|(key, existing)| key.eq_ignore_ascii_case(name) && existing == value)
        {
            continue;
        }
        let Ok(header_name) = header::HeaderName::from_bytes(name.as_bytes()) else {
            continue;
        };
        let Ok(header_value) = header::HeaderValue::from_str(value) else {
            continue;
        };
        parts_headers.insert(header_name, header_value);
        changed = true;
    }
    changed
}

/// 请求展示链：收到请求后先跑「接收后」，入库/拦截前再跑「显示前」；不触碰线上副本。
pub async fn request_display_body(
    state: &CaptureState,
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> Option<Vec<u8>> {
    let has_post_receive = state
        .pipeline
        .has_live_graph(HookPoint::PostReceive, Direction::Request);
    let has_pre_display = state
        .pipeline
        .has_live_graph(HookPoint::PreDisplay, Direction::Request);
    if !has_post_receive && !has_pre_display {
        return None;
    }
    let mut message = HookMessage::request(method, url, to_btree(headers), body.to_vec());
    if has_post_receive {
        state
            .pipeline
            .run(HookPoint::PostReceive, &mut message)
            .await;
    }
    if has_pre_display {
        state
            .pipeline
            .run(HookPoint::PreDisplay, &mut message)
            .await;
    }
    Some(message.body)
}

/// 请求收尾编排：拦截改包时先产出展示副本（编辑后明文），再跑「发送前」图回写线上格式。
/// 返回历史入库应使用的展示副本；无流水线参与时返回 None。
#[allow(clippy::too_many_arguments)]
pub async fn finalize_request(
    state: &CaptureState,
    parts: &mut http::request::Parts,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
    meta: &mut RequestMeta,
    request_was_modified: bool,
    view_body: Option<Vec<u8>>,
    is_modified: &mut bool,
) -> Option<Vec<u8>> {
    let edited_display = (request_was_modified && view_body.is_some()).then(|| body.clone());
    if request_was_modified && apply_request_pre_send(state, parts, headers, body, meta).await {
        *is_modified = true;
    }
    edited_display.or(view_body)
}

/// 请求「发送前」：把（可能被编辑过的）body/headers/url 跑发送前图并回写 parts。
/// 返回是否有图实际改动。
pub async fn apply_request_pre_send(
    state: &CaptureState,
    parts: &mut http::request::Parts,
    headers: &mut HashMap<String, String>,
    body: &mut Vec<u8>,
    meta: &mut RequestMeta,
) -> bool {
    if !state
        .pipeline
        .has_live_graph(HookPoint::PreSend, Direction::Request)
    {
        return false;
    }
    let mut message = HookMessage::request(
        parts.method.as_str(),
        &meta.url,
        to_btree(headers),
        body.clone(),
    );
    let results = state.pipeline.run(HookPoint::PreSend, &mut message).await;
    if !results.iter().any(|result| result.applied) {
        return false;
    }
    let mut changed = false;
    if message.url != meta.url {
        if let Ok(uri) = message.url.parse::<Uri>() {
            parts.uri = uri;
            // 图禁止写 Host（locate 跳过表）；URL 变化后移除旧 Host，按新 authority 重建。
            // 报文头映射同步移除，否则后续头同步循环会把旧 Host 插回 parts.headers。
            parts.headers.remove(header::HOST);
            message
                .headers
                .retain(|name, _| !name.eq_ignore_ascii_case("host"));
            changed = true;
        }
    }
    let next_headers: HashMap<String, String> = message.headers.into_iter().collect();
    if next_headers != *headers {
        if sync_headers(&mut parts.headers, headers, &next_headers) {
            changed = true;
        }
        *headers = next_headers;
    }
    if message.body != *body {
        *body = message.body;
        changed = true;
    }
    if changed {
        sync_content_length_after_rewrite(&mut parts.headers, body.len());
        *meta = request_meta(parts, headers);
    }
    changed
}

/// 响应展示链：收到上游响应后先跑「接收后」，拦截/入库前再跑「显示前」。
pub async fn response_display_body(
    state: &CaptureState,
    pending: &Pending,
    status: u16,
    headers: &http::HeaderMap,
    body: &[u8],
) -> Option<Vec<u8>> {
    let has_post_receive = state
        .pipeline
        .has_live_graph(HookPoint::PostReceive, Direction::Response);
    let has_pre_display = state
        .pipeline
        .has_live_graph(HookPoint::PreDisplay, Direction::Response);
    if !has_post_receive && !has_pre_display {
        return None;
    }
    let mut message = HookMessage::response(
        status,
        to_btree(&headers_to_map(headers)),
        body.to_vec(),
        &pending.request_dto.method,
        &pending.request_dto.url,
    );
    if has_post_receive {
        state
            .pipeline
            .run(HookPoint::PostReceive, &mut message)
            .await;
    }
    if has_pre_display {
        state
            .pipeline
            .run(HookPoint::PreDisplay, &mut message)
            .await;
    }
    Some(message.body)
}

/// 响应「发送前」（响应被拦截编辑后重加密回线上格式）；返回是否有图实际改动。
pub async fn apply_response_pre_send(
    state: &CaptureState,
    pending: &Pending,
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
) -> bool {
    if !state
        .pipeline
        .has_live_graph(HookPoint::PreSend, Direction::Response)
    {
        return false;
    }
    let mut message = HookMessage::response(
        parts.status.as_u16(),
        to_btree(&headers_to_map(&parts.headers)),
        body.clone(),
        &pending.request_dto.method,
        &pending.request_dto.url,
    );
    let results = state.pipeline.run(HookPoint::PreSend, &mut message).await;
    if !results.iter().any(|result| result.applied) {
        return false;
    }
    let mut changed = false;
    if message.status_code != 0 && message.status_code != parts.status.as_u16() {
        if let Ok(status) = http::StatusCode::from_u16(message.status_code) {
            parts.status = status;
            changed = true;
        }
    }
    let next_headers: HashMap<String, String> = message.headers.into_iter().collect();
    let current = headers_to_map(&parts.headers);
    if next_headers != current && sync_headers(&mut parts.headers, &current, &next_headers) {
        changed = true;
    }
    if message.body != *body {
        *body = message.body;
        changed = true;
    }
    if changed {
        sync_content_length_after_rewrite(&mut parts.headers, body.len());
    }
    changed
}
