//! 请求捕获主流程（`CaptureHandler::handle_request` 的实现体，保持 handler.rs 体量）。

use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use http_body_util::BodyExt;
use hudsucker::hyper::header;
use hudsucker::hyper::{Method, Request, Response, StatusCode};
use hudsucker::{Body, HttpContext, RequestOrResponse};
use tracing::warn;

use crate::db::RequestInsert;
use crate::intercept::{RequestFacts, RuleInput};
use crate::mock::{MockAction, ScriptRequest};
use crate::plugin::{HookKind, HookScope, WireHook};
use crate::utils::http_decode::header_value;

use super::super::cert_page;
use super::super::meta::{
    apply_request_modifications, build_intercept_view, error_response, file_extension,
    headers_to_map, non_empty, now, request_meta,
};
use super::super::{params, plugin_bridge, plugin_source, skip, traffic_bridge};
use super::intercept_wait;
use super::mock_bridge;
use super::persist_bridge;
use super::pipeline_bridge;
use super::request_hooks;
use super::response_flow;
use super::types::{CaptureState, Pending};

pub(super) async fn handle_request(
    state: &Arc<CaptureState>,
    pending_slot: &mut Option<Pending>,
    context: &HttpContext,
    request: Request<Body>,
) -> RequestOrResponse {
    if request.method() == Method::CONNECT {
        return request.into();
    }
    state.proxy_auto.note_first_request(context.client_addr);
    if skip::is_websocket_upgrade(&request) {
        return super::super::ws_handler::capture_handshake(state, context, request).await;
    }
    if let Some(response) =
        cert_page::intercept_cert_page(&request, state.cert.ca_pem(), state.proxy_port)
    {
        return response.into();
    }

    let authority = request
        .uri()
        .authority()
        .map(|value| value.to_string())
        .unwrap_or_default();
    if skip::is_dev_server(&authority) {
        return request.into();
    }

    let started = Instant::now();
    let (mut parts, body) = request.into_parts();
    let mut collected = match body.collect().await {
        Ok(collected) => collected.to_bytes().to_vec(),
        Err(error) => {
            warn!(%error, "failed to read proxied request body");
            return error_response(StatusCode::BAD_REQUEST).into();
        }
    };

    let proxy_auto = state.proxy_auto.snapshot();
    crate::proxy_auto::misc::apply_request_misc(&proxy_auto.misc, &mut parts, &mut collected);

    state
        .network_bridge
        .apply_request_headers(&mut parts.headers);
    let mut headers = headers_to_map(&parts.headers);
    let plugin_source = plugin_source::extract_plugin_source(&mut headers);
    parts.headers.remove(header::HeaderName::from_static(
        plugin_source::PLUGIN_SOURCE_HEADER,
    ));
    let mut meta = request_meta(&parts, &headers);
    let mut is_modified = false;
    let mut modified_response = None;
    let mut request_was_intercepted = false;
    let mut request_was_modified = false;
    let content_type = header_value(&headers, "content-type");
    let client_ip = context.client_addr.ip().to_string();
    let listener_port = state.proxy_port;
    let in_scope = state.intercept.in_scope(&meta.url);
    // Burp「Don't send items to Proxy history」：跳过的项不进历史、
    // 不发 captured 事件、不跑 PreSend/PostReceive/passive 插件链。
    let skip_history = proxy_auto.misc.skip_proxy_history
        || (proxy_auto.misc.skip_proxy_history_out_of_scope && !in_scope);
    let input = RuleInput {
        request: RequestFacts {
            method: parts.method.as_str(),
            url: &meta.url,
            host: &meta.host,
            scheme: &meta.scheme,
            client_ip: &client_ip,
            listener_port,
            headers: &headers,
            body: &collected,
            content_type: &content_type,
            in_scope,
        },
        response: None,
        request_was_modified: false,
        request_was_intercepted: false,
    };

    // 流水线展示链（接收后 → 显示前）：为拦截队列与历史生成展示副本；线上字节保持原样。
    let pipeline_view_body = pipeline_bridge::request_display_body(
        state,
        parts.method.as_str(),
        &meta.url,
        &headers,
        &collected,
    )
    .await;
    let wire_before_transforms = collected.clone();

    if state.intercept.request_matches(input) {
        request_was_intercepted = true;
        let queued_at = now();
        let mut view = build_intercept_view(
            &parts,
            &headers,
            pipeline_view_body.as_deref().unwrap_or(&collected),
            &meta,
            &queued_at,
        );
        if state.plugins.has_hook(HookKind::Decode, None) {
            let input = plugin_bridge::request_hook(
                parts.method.as_str(),
                &meta.url,
                &headers,
                &collected,
                content_type.clone(),
            );
            let result = state
                .plugins
                .run_request_chain(HookKind::Decode, WireHook::DecodeRequest, None, input, true)
                .await;
            if result.changed {
                view.decoded_body_base64 = Some(STANDARD.encode(&result.value.body));
                view.decoded_by = result.contributors;
                view.body_decoded = true;
            }
        }
        let (request_id, receiver) = state.intercept.enqueue(view);
        let action = intercept_wait::wait_action(&state.intercept, request_id, receiver).await;

        if action.action == "drop" {
            return Response::builder()
                .status(StatusCode::NO_CONTENT)
                .body(Body::empty())
                .expect("failed to build dropped response")
                .into();
        }
        if let Some(modifications) = action.modified_request {
            // 拦截改包发生在展示副本上：仅改头/URL 时保留展示明文正文，再由发送前图重加密。
            if let Some(view) = pipeline_view_body.as_ref() {
                collected = view.clone();
            }
            let changed = apply_request_modifications(
                &mut parts,
                &mut collected,
                &modifications,
                state.intercept.editing().update_content_length_on_request,
            );
            is_modified = changed;
            request_was_modified = changed;
            headers = headers_to_map(&parts.headers);
            meta = request_meta(&parts, &headers);
        }
        modified_response = action.modified_response;
    }

    if crate::proxy_auto::http::apply_http_request_rules(
        &proxy_auto.http_rules,
        &mut parts,
        &mut collected,
        in_scope,
        proxy_auto.http_only_in_scope,
    ) {
        is_modified = true;
        headers = headers_to_map(&parts.headers);
        meta = request_meta(&parts, &headers);
        crate::proxy::meta::sync_content_length_after_rewrite(&mut parts.headers, collected.len());
    }

    if !skip_history
        && state
            .plugins
            .has_hook(HookKind::PreSend, Some(HookScope::Proxy))
    {
        let input = plugin_bridge::request_hook(
            parts.method.as_str(),
            &meta.url,
            &headers,
            &collected,
            content_type.clone(),
        );
        let result = state
            .plugins
            .run_request_chain(
                HookKind::PreSend,
                WireHook::PreSend,
                Some(HookScope::Proxy),
                input,
                true,
            )
            .await;
        if result.changed {
            plugin_bridge::apply_request_hook(&mut parts, &mut collected, &result.value);
            is_modified = true;
            headers = headers_to_map(&parts.headers);
            meta = request_meta(&parts, &headers);
        }
    }

    // 会话自动替换（代理通道，默认关闭）与环境变量替换：Mock 与入库之前，
    // 历史记录与上行请求看到的是替换后的报文。
    let session_scope = state.scope.snapshot();
    if request_hooks::apply(
        state,
        &session_scope,
        &mut parts,
        &mut headers,
        &mut collected,
        &mut meta,
    )
    .await
    {
        is_modified = true;
    }

    // 拦截改包发生在展示副本上：先记明文用于历史入库，再经「发送前」图变回线上格式。
    // 未拦截改包但后续规则/插件/会话/环境改写了线上正文：旧展示副本已脱节，历史改存最终字节。
    let persist_view_input = if !request_was_modified
        && pipeline_view_body.is_some()
        && collected != wire_before_transforms
    {
        None
    } else {
        pipeline_view_body
    };
    let pipeline_persist_body = pipeline_bridge::finalize_request(
        state,
        &mut parts,
        &mut headers,
        &mut collected,
        &mut meta,
        request_was_modified,
        persist_view_input,
        &mut is_modified,
    )
    .await;

    let mock = state
        .mock
        .resolve(&ScriptRequest {
            method: parts.method.as_str(),
            url: &meta.url,
            headers: &headers,
            body: &collected,
        })
        .await;
    let content_type = non_empty(header_value(&headers, "content-type"));
    let persist_body = pipeline_persist_body.unwrap_or_else(|| collected.clone());
    let has_body_params =
        params::has_body_params(content_type.as_deref().unwrap_or_default(), &persist_body);
    let user_agent = non_empty(header_value(&headers, "user-agent"));
    let referrer = non_empty(header_value(&headers, "referer"));
    let timestamp = now();
    let mut data = RequestInsert {
        project_id: 1,
        method: parts.method.as_str().to_string(),
        url: meta.url.clone(),
        host: meta.host.clone(),
        path: meta.path.clone(),
        query: meta.query.clone(),
        headers: headers.clone(),
        body: persist_body.clone(),
        content_type: content_type.clone(),
        timestamp: timestamp.clone(),
        port: i64::from(meta.port),
        listen_port: Some(i64::from(state.proxy_port)),
        ip_address: Some(client_ip.clone()),
        is_tls: meta.scheme.eq_ignore_ascii_case("https"),
        has_params: meta.query.is_some(),
        has_body_params,
        is_modified,
        file_extension: file_extension(&meta.path),
        user_agent: user_agent.clone(),
        referrer,
        start_time: Some(timestamp.clone()),
        end_time: None,
        page_title: None,
        note: mock
            .as_ref()
            .map(|resolution| format!("[Mock] {}", resolution.rule_name)),
        color: None,
        source: plugin_source.unwrap_or_else(|| "proxy".to_string()),
        logger_captured: false,
    };

    let (logger_captured, traffic_pending) = traffic_bridge::decide_request(&state.traffic, &data);
    data.logger_captured = logger_captured;

    let pending = persist_bridge::persist_request(
        state,
        &data,
        started,
        skip_history,
        modified_response,
        request_was_intercepted,
        request_was_modified,
        traffic_pending,
        client_ip,
        listener_port,
    )
    .await;
    *pending_slot = pending.clone();

    if let Some(resolution) = mock {
        match resolution.action {
            MockAction::Forward { authority, use_ssl } => {
                mock_bridge::apply_mock_forward(&mut parts, &authority, use_ssl);
            }
            MockAction::Respond(payload) => {
                if resolution.delay_ms > 0 {
                    tokio::time::sleep(Duration::from_millis(resolution.delay_ms)).await;
                }
                let response = mock_bridge::mock_response(payload);
                let Some(pending) = pending else {
                    return response.into();
                };
                *pending_slot = None;
                return response_flow::finish_buffered(Arc::clone(state), pending, response)
                    .await
                    .into();
            }
        }
    }

    parts.headers.remove(header::TRANSFER_ENCODING);
    RequestOrResponse::Request(Request::from_parts(parts, Body::from(collected)))
}
