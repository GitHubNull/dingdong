use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;

use chrono::{SecondsFormat, Utc};
use http::HeaderMap;
use http_body_util::BodyExt;
use hudsucker::hyper::header;
use hudsucker::hyper::{Method, Request, Response, StatusCode};
use hudsucker::{Body, HttpContext, HttpHandler, RequestOrResponse};
use tauri::{AppHandle, Emitter};
use tracing::warn;

use crate::cert::CertManager;
use crate::db::{Db, RequestInsert, ResponseInsert};
use crate::dto::{RequestDto, ResponseDto};
use crate::events;
use crate::utils::http_decode::header_value;

use super::skip;

pub struct CaptureState {
    pub db: Db,
    pub app: AppHandle,
    pub cert: Arc<CertManager>,
    pub proxy_port: u16,
}

#[derive(Clone)]
struct Pending {
    request_id: i64,
    start: Instant,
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

        if host == "goditing" {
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
                r#"attachment; filename="goditing-ca.crt""#,
            )
            .body(Body::from(self.state.cert.ca_pem().to_string()))
            .expect("failed to build CA response")
    }

    fn landing_response(&self) -> Response<Body> {
        let html = format!(
            r#"<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>叮咚 CA 证书下载</title></head><body style="font-family:sans-serif;max-width:640px;margin:48px auto">
<h2>叮咚代理运行中</h2><p>下载 CA 根证书并安装到系统信任存储：</p>
<p><a href="/cert">下载 CA 证书（goditing-ca.crt）</a></p>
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
        let collected = match body.collect().await {
            Ok(collected) => collected.to_bytes().to_vec(),
            Err(error) => {
                warn!(%error, "failed to read proxied request body");
                return error_response(StatusCode::BAD_REQUEST).into();
            }
        };

        let headers = headers_to_map(&parts.headers);
        let content_type = non_empty(header_value(&headers, "content-type"));
        let user_agent = non_empty(header_value(&headers, "user-agent"));
        let referrer = non_empty(header_value(&headers, "referer"));
        let scheme = parts.uri.scheme_str().unwrap_or("http");
        let authority = parts
            .uri
            .authority()
            .map(|value| value.to_string())
            .or_else(|| non_empty(header_value(&headers, "host")))
            .unwrap_or_default();
        let (host, explicit_port) = skip::split_authority(&authority);
        let default_port = if scheme.eq_ignore_ascii_case("https") {
            443
        } else {
            80
        };
        let port = explicit_port.unwrap_or(default_port);
        let path = parts.uri.path().to_string();
        let query = parts.uri.query().map(str::to_string);
        let path_and_query = match &query {
            Some(query) => format!("{path}?{query}"),
            None => path.clone(),
        };
        let url = format!("{scheme}://{authority}{path_and_query}");
        let timestamp = now();

        let data = RequestInsert {
            project_id: 1,
            method: parts.method.as_str().to_string(),
            url,
            host,
            path: path.clone(),
            query: query.clone(),
            headers: headers.clone(),
            body: collected.clone(),
            content_type: content_type.clone(),
            timestamp: timestamp.clone(),
            port: i64::from(port),
            ip_address: Some(context.client_addr.ip().to_string()),
            is_tls: scheme.eq_ignore_ascii_case("https"),
            has_params: query.is_some(),
            is_modified: false,
            file_extension: file_extension(&path),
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
                let dto = request_dto(&data, request_id, sequence);
                if let Err(error) = self.state.app.emit(events::REQUEST_CAPTURED, dto) {
                    warn!(%error, "failed to emit request:captured");
                }
                self.pending = Some(Pending {
                    request_id,
                    start: started,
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
        let collected = match body.collect().await {
            Ok(collected) => collected.to_bytes().to_vec(),
            Err(error) => {
                warn!(%error, "failed to read proxied response body");
                return error_response(StatusCode::BAD_GATEWAY);
            }
        };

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
        let app = self.state.app.clone();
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
                    if let Err(error) = app.emit(events::RESPONSE_CAPTURED, dto) {
                        warn!(%error, "failed to emit response:captured");
                    }
                }
                Err(error) => warn!(%error, "failed to persist proxied response"),
            }
        });

        parts.headers.remove(header::TRANSFER_ENCODING);
        Response::from_parts(parts, Body::from(collected))
    }
}

fn headers_to_map(headers: &HeaderMap) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for (name, value) in headers {
        let value = value.to_str().unwrap_or_default();
        map.entry(name.as_str().to_string())
            .and_modify(|existing: &mut String| {
                existing.push_str(", ");
                existing.push_str(value);
            })
            .or_insert_with(|| value.to_string());
    }
    map
}

fn request_dto(data: &RequestInsert, id: i64, sequence: i64) -> RequestDto {
    let timestamp = data.timestamp.clone();
    RequestDto {
        id,
        project_id: data.project_id,
        sequence_number: sequence,
        method: data.method.clone(),
        url: data.url.clone(),
        host: data.host.clone(),
        path: data.path.clone(),
        query: data.query.clone().unwrap_or_default(),
        headers: data.headers.clone(),
        body: String::new(),
        content_type: data.content_type.clone().unwrap_or_default(),
        note: data.note.clone(),
        color: data.color.clone(),
        data_sequence: sequence,
        port: data.port,
        status_code: 0,
        date_time: timestamp.clone(),
        response_length: 0,
        has_params: data.has_params,
        is_modified: data.is_modified,
        is_tls: data.is_tls,
        file_extension: data.file_extension.clone(),
        user_agent: data.user_agent.clone(),
        ip_address: data.ip_address.clone(),
        start_time: data.start_time.clone(),
        end_time: data.end_time.clone(),
        page_title: data.page_title.clone(),
        referrer: data.referrer.clone(),
        timestamp: timestamp.clone(),
        created_at: timestamp.clone(),
        updated_at: timestamp,
    }
}

fn file_extension(path: &str) -> Option<String> {
    let name = path.rsplit('/').next()?;
    let (_, extension) = name.rsplit_once('.')?;
    if extension.is_empty() {
        None
    } else {
        Some(extension.to_string())
    }
}

fn non_empty(value: String) -> Option<String> {
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

fn error_response(status: StatusCode) -> Response<Body> {
    Response::builder()
        .status(status)
        .body(Body::from(
            status.canonical_reason().unwrap_or("Proxy error"),
        ))
        .expect("failed to build proxy error response")
}

fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
