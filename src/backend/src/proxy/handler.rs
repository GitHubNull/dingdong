mod intercept_wait;
mod network_bridge;
mod response_flow;
mod response_intercept;
mod types;

pub use network_bridge::NetworkBridge;

use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use http_body_util::BodyExt;
use hudsucker::hyper::header::{self, HeaderName, HeaderValue};
use hudsucker::hyper::{Method, Request, Response, StatusCode, Uri};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};
use tracing::warn;

use crate::db::RequestInsert;
use crate::dto::RequestDto;
use crate::events;
use crate::intercept::{RequestFacts, RuleInput};
use crate::mock::{MockAction, MockPayload, ScriptRequest};
use crate::plugin::{HookKind, HookScope, WireHook};
use crate::utils::http_decode::header_value;

use super::cert_page;
use super::meta::{
    apply_request_modifications, build_intercept_view, error_response, file_extension,
    headers_to_map, non_empty, now, request_dto, request_meta,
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
    async fn handle_request(
        &mut self,
        context: &HttpContext,
        request: Request<Body>,
    ) -> RequestOrResponse {
        if request.method() == Method::CONNECT {
            return request.into();
        }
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

        if self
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

        let mut pending = None;
        match self.state.db.insert_request(data.clone()).await {
            Ok((request_id, sequence)) => {
                let view = plugin_bridge::request_hook(
                    &data.method,
                    &data.url,
                    &data.headers,
                    &data.body,
                    data.content_type.clone().unwrap_or_default(),
                );
                plugin_bridge::spawn_annotate_request(
                    &self.state.plugins,
                    &self.state.db,
                    &self.state.emit,
                    request_id,
                    view.clone(),
                );
                let dto: RequestDto = request_dto(&data, request_id, sequence);
                if let Ok(payload) = serde_json::to_value(&dto) {
                    (self.state.emit)(events::REQUEST_CAPTURED, payload);
                }
                let value = Pending {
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
                };
                self.pending = Some(value.clone());
                pending = Some(value);
            }
            Err(error) => warn!(%error, "failed to persist proxied request"),
        }

        if let Some(resolution) = mock {
            match resolution.action {
                MockAction::Forward { authority, use_ssl } => {
                    let scheme = if use_ssl { "https" } else { "http" };
                    let path = parts
                        .uri
                        .path_and_query()
                        .map(|value| value.as_str().to_string())
                        .unwrap_or_else(|| "/".to_string());
                    match Uri::builder()
                        .scheme(scheme)
                        .authority(authority.as_str())
                        .path_and_query(path)
                        .build()
                    {
                        Ok(uri) => parts.uri = uri,
                        Err(error) => warn!(%error, %authority, "mock forward URI invalid"),
                    }
                    if let Ok(value) = HeaderValue::from_str(&authority) {
                        parts.headers.insert(header::HOST, value);
                    }
                }
                MockAction::Respond(payload) => {
                    if resolution.delay_ms > 0 {
                        tokio::time::sleep(Duration::from_millis(resolution.delay_ms)).await;
                    }
                    let response = mock_response(payload);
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
}

fn mock_response(payload: MockPayload) -> Response<Body> {
    let status = StatusCode::from_u16(payload.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let length = payload.body.len();
    let mut response = Response::new(Body::from(payload.body));
    *response.status_mut() = status;
    let headers = response.headers_mut();
    for (name, value) in payload.headers {
        let (Ok(name), Ok(value)) = (
            HeaderName::from_bytes(name.as_bytes()),
            HeaderValue::from_str(&value),
        ) else {
            continue;
        };
        headers.insert(name, value);
    }
    headers.remove(header::TRANSFER_ENCODING);
    headers.insert(header::CONTENT_LENGTH, HeaderValue::from(length));
    response
}
