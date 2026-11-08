mod network_bridge;
mod types;

pub use network_bridge::NetworkBridge;

use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use http_body_util::BodyExt;
use hudsucker::hyper::header;
use hudsucker::hyper::{Method, Request, Response, StatusCode};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};
use tracing::warn;

use crate::db::{RequestInsert, ResponseInsert};
use crate::dto::{RequestDto, ResponseDto};
use crate::events;
use crate::intercept::InterceptAction;
use crate::plugin::{HookKind, HookScope, WireHook};
use crate::utils::http_decode::header_value;

use super::cert_page;
use super::meta::{
    apply_request_modifications, apply_response_modifications, build_intercept_view,
    error_response, file_extension, headers_to_map, non_empty, now, request_dto, request_meta,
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

        let mut headers = headers_to_map(&parts.headers);
        let plugin_source = plugin_source::extract_plugin_source(&mut headers);
        parts.headers.remove(header::HeaderName::from_static(
            plugin_source::PLUGIN_SOURCE_HEADER,
        ));
        let mut meta = request_meta(&parts, &headers);
        let mut is_modified = false;
        let mut modified_response = None;
        let content_type = header_value(&headers, "content-type");

        if self
            .state
            .intercept
            .matches(parts.method.as_str(), &meta.url, &meta.host, &content_type)
        {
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
            let action = match tokio::time::timeout(Duration::from_secs(30), receiver).await {
                Ok(Ok(action)) => action,
                _ => {
                    self.state.intercept.remove(&request_id);
                    warn!(request_id = %request_id, "intercept wait timed out; forwarding original request");
                    InterceptAction::forward()
                }
            };

            if action.action == "drop" {
                return Response::builder()
                    .status(StatusCode::NO_CONTENT)
                    .body(Body::empty())
                    .expect("failed to build dropped response")
                    .into();
            }
            if let Some(modifications) = action.modified_request {
                is_modified =
                    apply_request_modifications(&mut parts, &mut collected, &modifications);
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
            ip_address: Some(context.client_addr.ip().to_string()),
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
            note: None,
            color: None,
            source: plugin_source.unwrap_or_else(|| "proxy".to_string()),
            logger_captured: false,
        };

        let (logger_captured, traffic_pending) =
            traffic_bridge::decide_request(&self.state.traffic, &data);
        data.logger_captured = logger_captured;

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
                self.pending = Some(Pending {
                    request_id,
                    start: started,
                    modified_response,
                    request_view: view,
                    request_dto: dto,
                    traffic_pending,
                });
            }
            Err(error) => warn!(%error, "failed to persist proxied request"),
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

        let response = self
            .state
            .network_bridge
            .on_response(&pending.request_view, response)
            .await;
        let (mut parts, body) = response.into_parts();
        let mut collected = match body.collect().await {
            Ok(collected) => collected.to_bytes().to_vec(),
            Err(error) => {
                warn!(%error, "failed to read proxied response body");
                return error_response(StatusCode::BAD_GATEWAY);
            }
        };

        if let Some(modifications) = pending.modified_response.as_ref() {
            apply_response_modifications(&mut parts, &mut collected, modifications);
        }

        if self
            .state
            .plugins
            .has_hook(HookKind::PostReceive, Some(HookScope::Proxy))
        {
            let headers_now = headers_to_map(&parts.headers);
            let input = plugin_bridge::response_hook(
                parts.status.as_u16(),
                &headers_now,
                &collected,
                header_value(&headers_now, "content-type"),
            );
            let result = self
                .state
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

        let headers = headers_to_map(&parts.headers);
        let size = collected.len() as i64;
        let status_code = i64::from(parts.status.as_u16());
        let status = parts
            .status
            .canonical_reason()
            .map(|reason| format!("{} {}", parts.status.as_u16(), reason))
            .unwrap_or_else(|| parts.status.as_u16().to_string());
        let content_type = non_empty(header_value(&headers, "content-type"));
        let duration = pending.start.elapsed().as_millis() as i64;
        let timestamp = now();
        let request_id = pending.request_id;
        let promote_logger = traffic_bridge::should_promote(
            pending.traffic_pending.as_ref(),
            status_code,
            content_type.as_deref(),
            &headers,
            &collected,
        );

        let data = ResponseInsert {
            request_id,
            status_code,
            status: status.clone(),
            headers: headers.clone(),
            body: collected.clone(),
            content_type: content_type.clone(),
            size,
            duration,
            timestamp: timestamp.clone(),
            promote_logger,
        };

        let db = self.state.db.clone();
        let emit = Arc::clone(&self.state.emit);
        let promoted_dto = pending.request_dto;
        let response_view = plugin_bridge::response_hook(
            parts.status.as_u16(),
            &headers,
            &collected,
            content_type.clone().unwrap_or_default(),
        );
        plugin_bridge::spawn_annotate_response(
            &self.state.plugins,
            &self.state.db,
            &self.state.emit,
            request_id,
            pending.request_view.clone(),
            response_view,
        );
        tokio::spawn(async move {
            match db.insert_response(data).await {
                Ok(response_id) => {
                    if promote_logger {
                        let promoted =
                            traffic_bridge::promoted_dto(&promoted_dto, status_code, size);
                        if let Ok(payload) = serde_json::to_value(&promoted) {
                            emit(events::TRAFFIC_ENTRY_PROMOTED, payload);
                        }
                    }
                    let dto = ResponseDto {
                        id: response_id,
                        request_id,
                        status_code,
                        status,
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

        parts.headers.remove(header::TRANSFER_ENCODING);
        Response::from_parts(parts, Body::from(collected))
    }
}
