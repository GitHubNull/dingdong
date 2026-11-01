use std::sync::Arc;
use std::time::{Duration, Instant};

use http_body_util::BodyExt;
use hudsucker::hyper::header;
use hudsucker::hyper::{Method, Request, Response, StatusCode};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};
use tracing::warn;

use crate::cert::CertManager;
use crate::db::{Db, RequestInsert, ResponseInsert};
use crate::dto::{RequestDto, ResponseDto};
use crate::events::{self, EventSink};
use crate::intercept::{InterceptAction, InterceptState, ModifiedResponse};
use crate::utils::http_decode::header_value;

use super::meta::{
    apply_request_modifications, apply_response_modifications, build_intercept_view,
    error_response, file_extension, headers_to_map, non_empty, now, request_dto, request_meta,
};
use super::params;
use super::skip;

pub struct CaptureState {
    pub db: Db,
    pub emit: EventSink,
    pub cert: Arc<CertManager>,
    pub intercept: Arc<InterceptState>,
    pub proxy_port: u16,
}

#[derive(Clone)]
struct Pending {
    request_id: i64,
    start: Instant,
    modified_response: Option<ModifiedResponse>,
}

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

    fn cert_response(&self, request: &Request<Body>) -> Option<Response<Body>> {
        let authority = request
            .uri()
            .authority()
            .map(|value| value.to_string())
            .or_else(|| {
                request
                    .headers()
                    .get(header::HOST)
                    .and_then(|value| value.to_str().ok())
                    .map(str::to_string)
            })
            .unwrap_or_default();
        let (host, port) = skip::split_authority(&authority);
        let host = host.to_ascii_lowercase();

        if host == "dingdong" {
            return Some(self.ca_response());
        }
        if matches!(host.as_str(), "localhost" | "127.0.0.1" | "::1")
            && port == Some(self.state.proxy_port)
        {
            let path = request.uri().path();
            if path == "/cert" || path == "/ca.crt" {
                return Some(self.ca_response());
            }
            return Some(self.landing_response());
        }
        None
    }

    fn ca_response(&self) -> Response<Body> {
        Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "application/x-x509-ca-cert")
            .header(
                header::CONTENT_DISPOSITION,
                r#"attachment; filename="dingdong-ca.crt""#,
            )
            .body(Body::from(self.state.cert.ca_pem().to_string()))
            .expect("failed to build CA response")
    }

    fn landing_response(&self) -> Response<Body> {
        let html = format!(
            r#"<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>叮咚 CA 证书下载</title></head><body style="font-family:sans-serif;max-width:640px;margin:48px auto">
<h2>叮咚代理运行中</h2><p>下载 CA 根证书并安装到系统信任存储：</p>
<p><a href="/cert">下载 CA 证书（dingdong-ca.crt）</a></p>
<p>代理端口：{}</p></body></html>"#,
            self.state.proxy_port
        );
        Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
            .body(Body::from(html))
            .expect("failed to build certificate landing page")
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
            return request.into();
        }
        if let Some(response) = self.cert_response(&request) {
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
            let view = build_intercept_view(&parts, &headers, &collected, &meta, &queued_at);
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

        let content_type = non_empty(header_value(&headers, "content-type"));
        let has_body_params =
            params::has_body_params(content_type.as_deref().unwrap_or_default(), &collected);
        let user_agent = non_empty(header_value(&headers, "user-agent"));
        let referrer = non_empty(header_value(&headers, "referer"));
        let timestamp = now();
        let data = RequestInsert {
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
        };

        match self.state.db.insert_request(data.clone()).await {
            Ok((request_id, sequence)) => {
                let dto: RequestDto = request_dto(&data, request_id, sequence);
                if let Ok(payload) = serde_json::to_value(&dto) {
                    (self.state.emit)(events::REQUEST_CAPTURED, payload);
                }
                self.pending = Some(Pending {
                    request_id,
                    start: started,
                    modified_response,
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
        };

        let db = self.state.db.clone();
        let emit = Arc::clone(&self.state.emit);
        tokio::spawn(async move {
            match db.insert_response(data).await {
                Ok(response_id) => {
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
