mod intercept_wait;
mod mock_bridge;
mod network_bridge;
mod persist_bridge;
mod response_flow;
mod response_intercept;
mod session_hook;
mod tls_gate;
mod types;

pub use network_bridge::NetworkBridge;

use std::future::Future;
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use http_body_util::BodyExt;
use hudsucker::hyper::header;
use hudsucker::hyper::{Method, Request, Response, StatusCode};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};
use tracing::warn;

use crate::db::RequestInsert;
use crate::intercept::{RequestFacts, RuleInput};
use crate::mock::{MockAction, ScriptRequest};
use crate::plugin::{HookKind, HookScope, WireHook};
use crate::utils::http_decode::header_value;

use super::cert_page;
use super::meta::{
    apply_request_modifications, build_intercept_view, error_response, file_extension,
    headers_to_map, non_empty, now, request_meta,
};
use super::params;
use super::plugin_bridge;
use super::plugin_source;
use super::skip;
use super::traffic_bridge;
pub(crate) use types::CaptureState;
use types::Pending;

#[derive(Clone)]
pub struct CaptureHandler {
    state: Arc<CaptureState>,
    pending: Option<Pending>,
}

impl CaptureHandler {
    pub fn new(state: Arc<CaptureState>) -> Self {
        Self {
            state,
            pending: None,
        }
    }
}

impl HttpHandler for CaptureHandler {
    async fn should_intercept_connect(
        &mut self,
        context: &HttpContext,
        request: &Request<Body>,
    ) -> bool {
        tls_gate::record_connect(&self.state, context, request);
        true
    }

    async fn should_intercept_tls(
        &mut self,
        context: &HttpContext,
        client_hello: hudsucker::rustls::server::ClientHello<'_>,
    ) -> bool {
        // hudsucker 语义：true = MITM；tls_gate 返回 true = 命中直通，需取反。
        !tls_gate::bypass_tls(&self.state, context, client_hello)
    }

    async fn handle_request(
        &mut self,
        context: &HttpContext,
        request: Request<Body>,
    ) -> RequestOrResponse {
        if request.method() == Method::CONNECT {
            return request.into();
        }
        self.state
            .proxy_auto
            .note_first_request(context.client_addr);
        if skip::is_websocket_upgrade(&request) {
            return super::ws_handler::capture_handshake(&self.state, context, request).await;
        }
        if let Some(response) = cert_page::intercept_cert_page(
            &request,
            self.state.cert.ca_pem(),
            self.state.proxy_port,
        ) {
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

        let proxy_auto = self.state.proxy_auto.snapshot();
        crate::proxy_auto::misc::apply_request_misc(&proxy_auto.misc, &mut parts, &mut collected);

        self.state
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
        let listener_port = self.state.proxy_port;
        let in_scope = self.state.intercept.in_scope(&meta.url);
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

        if self.state.intercept.request_matches(input) {
            request_was_intercepted = true;
            let queued_at = now();
            let mut view = build_intercept_view(&parts, &headers, &collected, &meta, &queued_at);
            if self.state.plugins.has_hook(HookKind::Decode, None) {
                let input = plugin_bridge::request_hook(
                    parts.method.as_str(),
                    &meta.url,
                    &headers,
                    &collected,
                    content_type.clone(),
                );
                let result = self
                    .state
                    .plugins
                    .run_request_chain(HookKind::Decode, WireHook::DecodeRequest, None, input, true)
                    .await;
                if result.changed {
                    view.decoded_body_base64 = Some(STANDARD.encode(&result.value.body));
                    view.decoded_by = result.contributors;
                    view.body_decoded = true;
                }
            }
            let (request_id, receiver) = self.state.intercept.enqueue(view);
            let action =
                intercept_wait::wait_action(&self.state.intercept, request_id, receiver).await;

            if action.action == "drop" {
                return Response::builder()
                    .status(StatusCode::NO_CONTENT)
                    .body(Body::empty())
                    .expect("failed to build dropped response")
                    .into();
            }
            if let Some(modifications) = action.modified_request {
                let changed = apply_request_modifications(
                    &mut parts,
                    &mut collected,
                    &modifications,
                    self.state
                        .intercept
                        .editing()
                        .update_content_length_on_request,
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
            crate::proxy::meta::sync_content_length_after_rewrite(
                &mut parts.headers,
                collected.len(),
            );
        }

        if !skip_history
            && self
                .state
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
            let result = self
                .state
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

        // 会话自动替换（代理通道，默认关闭）：拦截与插件 PreSend 之后、Mock 与入库之前，
        // 历史记录与上行请求看到的是替换后的报文。
        let session_scope = self.state.scope.snapshot();
        if session_hook::apply(
            &self.state.session,
            &session_scope,
            &meta.url,
            &mut parts,
            &mut headers,
            &mut collected,
        ) {
            is_modified = true;
        }

        let mock = self
            .state
            .mock
            .resolve(&ScriptRequest {
                method: parts.method.as_str(),
                url: &meta.url,
                headers: &headers,
                body: &collected,
            })
            .await;
        let content_type = non_empty(header_value(&headers, "content-type"));
        let has_body_params =
            params::has_body_params(content_type.as_deref().unwrap_or_default(), &collected);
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
            body: collected.clone(),
            content_type: content_type.clone(),
            timestamp: timestamp.clone(),
            port: i64::from(meta.port),
            listen_port: Some(i64::from(self.state.proxy_port)),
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

        let (logger_captured, traffic_pending) =
            traffic_bridge::decide_request(&self.state.traffic, &data);
        data.logger_captured = logger_captured;

        let pending = persist_bridge::persist_request(
            &self.state,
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
        self.pending = pending.clone();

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
                    self.pending = None;
                    return response_flow::finish_buffered(
                        Arc::clone(&self.state),
                        pending,
                        response,
                    )
                    .await
                    .into();
                }
            }
        }

        parts.headers.remove(header::TRANSFER_ENCODING);
        RequestOrResponse::Request(Request::from_parts(parts, Body::from(collected)))
    }

    async fn handle_response(
        &mut self,
        _context: &HttpContext,
        response: Response<Body>,
    ) -> Response<Body> {
        let Some(pending) = self.pending.take() else {
            return response;
        };

        let bridge = &self.state.network_bridge;
        let response = bridge.on_response(&pending.request_view, response).await;
        response_flow::finish_response(Arc::clone(&self.state), pending, response).await
    }

    fn handle_error(
        &mut self,
        _context: &HttpContext,
        err: hyper_util::client::legacy::Error,
    ) -> impl Future<Output = Response<Body>> + Send {
        let state = Arc::clone(&self.state);
        async move {
            let detail = crate::utils::error_chain::format_error_chain(&err);
            warn!(error = %detail, "failed to forward proxied request");
            let suppress = state.proxy_auto.snapshot().misc.suppress_error_messages;
            crate::proxy_auto::misc::proxy_error_response(suppress, &detail)
        }
    }
}
