use std::collections::HashMap;

use base64::Engine;
use chrono::{SecondsFormat, Utc};
use http::header::{HeaderName, HeaderValue};
use http::{HeaderMap, Method, Uri};
use hudsucker::hyper::{header, Response, StatusCode};
use hudsucker::Body;

use crate::db::RequestInsert;
use crate::dto::RequestDto;
use crate::intercept::{InterceptView, ModifiedRequest, ModifiedResponse};
use crate::utils::http_decode::header_value;

use super::skip;

pub struct RequestMeta {
    pub scheme: String,
    pub host: String,
    pub port: u16,
    pub path: String,
    pub query: Option<String>,
    pub url: String,
}

pub fn request_meta(
    parts: &http::request::Parts,
    headers: &HashMap<String, String>,
) -> RequestMeta {
    let scheme = parts.uri.scheme_str().unwrap_or("http").to_string();
    let authority = parts
        .uri
        .authority()
        .map(|value| value.to_string())
        .or_else(|| non_empty(header_value(headers, "host")))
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

    RequestMeta {
        scheme,
        host,
        port,
        path,
        query,
        url,
    }
}

pub fn headers_to_map(headers: &HeaderMap) -> HashMap<String, String> {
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

fn map_to_header_map(map: &HashMap<String, String>) -> HeaderMap {
    let mut headers = HeaderMap::new();
    for (name, value) in map {
        let Ok(name) = HeaderName::from_bytes(name.as_bytes()) else {
            continue;
        };
        let Ok(value) = HeaderValue::from_str(value) else {
            continue;
        };
        headers.insert(name, value);
    }
    headers
}

pub fn apply_request_modifications(
    parts: &mut http::request::Parts,
    body: &mut Vec<u8>,
    modifications: &ModifiedRequest,
    update_content_length: bool,
) -> bool {
    let mut changed = false;

    if let Some(method) = &modifications.method {
        if let Ok(method) = Method::from_bytes(method.as_bytes()) {
            parts.method = method;
            changed = true;
        }
    }
    if let Some(url) = &modifications.url {
        if let Ok(uri) = url.parse::<Uri>() {
            parts.uri = uri;
            parts.headers.remove(header::HOST);
            changed = true;
        }
    }
    if let Some(headers) = &modifications.headers {
        parts.headers = map_to_header_map(headers);
        changed = true;
    }
    if let Some(content_type) = &modifications.content_type {
        if let Ok(value) = HeaderValue::from_str(content_type) {
            parts.headers.insert(header::CONTENT_TYPE, value);
            changed = true;
        }
    }
    if let Some(encoded) = &modifications.body_base64 {
        if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(encoded) {
            *body = bytes;
            changed = true;
        }
    } else if let Some(new_body) = &modifications.body {
        *body = new_body.as_bytes().to_vec();
        changed = true;
    }
    if changed {
        parts.headers.remove(header::TRANSFER_ENCODING);
        update_content_length_header(&mut parts.headers, body.len(), update_content_length);
    }
    changed
}

pub(crate) fn update_content_length_header(headers: &mut HeaderMap, length: usize, update: bool) {
    if !update {
        headers.remove(header::CONTENT_LENGTH);
        return;
    }
    let had_length = headers.contains_key(header::CONTENT_LENGTH);
    if !had_length && length == 0 {
        headers.remove(header::CONTENT_LENGTH);
        return;
    }
    match HeaderValue::from_str(&length.to_string()) {
        Ok(value) => {
            headers.insert(header::CONTENT_LENGTH, value);
        }
        Err(_) => {
            headers.remove(header::CONTENT_LENGTH);
        }
    }
}

/// 自动改写后的统一收口：移除 Transfer-Encoding 并同步 Content-Length。
pub fn sync_content_length_after_rewrite(headers: &mut HeaderMap, length: usize) {
    headers.remove(header::TRANSFER_ENCODING);
    update_content_length_header(headers, length, true);
}

pub fn apply_response_modifications(
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
    modifications: &ModifiedResponse,
    update_content_length: bool,
) -> bool {
    let mut changed = false;

    if let Some(code) = modifications.status_code {
        if let Ok(code) = u16::try_from(code) {
            if let Ok(status) = StatusCode::from_u16(code) {
                parts.status = status;
                changed = true;
            }
        }
    }
    if let Some(headers) = &modifications.headers {
        parts.headers = map_to_header_map(headers);
        changed = true;
    }
    if let Some(content_type) = &modifications.content_type {
        if let Ok(value) = HeaderValue::from_str(content_type) {
            parts.headers.insert(header::CONTENT_TYPE, value);
            changed = true;
        }
    }
    if let Some(new_body) = &modifications.body {
        *body = new_body.as_bytes().to_vec();
        changed = true;
    }
    if changed {
        parts.headers.remove(header::TRANSFER_ENCODING);
        update_content_length_header(&mut parts.headers, body.len(), update_content_length);
    }
    changed
}

pub fn build_intercept_view(
    parts: &http::request::Parts,
    headers: &HashMap<String, String>,
    body: &[u8],
    meta: &RequestMeta,
    timestamp: &str,
) -> InterceptView {
    let body_text = String::from_utf8_lossy(body).to_string();
    let content_type = header_value(headers, "content-type");
    InterceptView {
        id: String::new(),
        method: parts.method.as_str().to_string(),
        url: meta.url.clone(),
        host: meta.host.clone(),
        path: meta.path.clone(),
        headers: headers.clone(),
        body: body_text.clone(),
        request_body: body_text,
        content_type,
        kind: "http".to_string(),
        direction: None,
        frame_type: None,
        session_id: None,
        frame_id: None,
        timestamp: timestamp.to_string(),
        date_time: timestamp.to_string(),
        is_modified: false,
        is_modified_camel: false,
        intercepted: true,
        target_port: meta.port,
        has_params: meta.query.is_some(),
        has_params_camel: meta.query.is_some(),
        is_tls: meta.scheme.eq_ignore_ascii_case("https"),
        data_sequence: 0,
        status_code: 0,
        response_status: String::new(),
        response_headers: HashMap::new(),
        response_body: String::new(),
        response_content_type: String::new(),
        response_length: 0,
        duration: 0,
        modified_request: None,
        modified_response: None,
        decoded_body_base64: None,
        decoded_by: Vec::new(),
        body_decoded: false,
    }
}

pub struct ResponseViewData<'a> {
    pub parts: &'a http::response::Parts,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
}

pub fn build_response_intercept_view(
    request: &RequestDto,
    request_headers: &HashMap<String, String>,
    request_body: &[u8],
    response: ResponseViewData<'_>,
    duration: i64,
    timestamp: &str,
) -> InterceptView {
    let request_body = String::from_utf8_lossy(request_body).to_string();
    let response_body = String::from_utf8_lossy(response.body).to_string();
    let status = response.parts.status;
    let status_text = status
        .canonical_reason()
        .map(|reason| format!("{} {}", status.as_u16(), reason))
        .unwrap_or_else(|| status.as_u16().to_string());
    InterceptView {
        id: String::new(),
        method: request.method.clone(),
        url: request.url.clone(),
        host: request.host.clone(),
        path: request.path.clone(),
        headers: request_headers.clone(),
        body: request_body.clone(),
        request_body,
        content_type: request.content_type.clone(),
        kind: "response".to_string(),
        direction: None,
        frame_type: None,
        session_id: None,
        frame_id: None,
        timestamp: timestamp.to_string(),
        date_time: timestamp.to_string(),
        is_modified: false,
        is_modified_camel: false,
        intercepted: true,
        target_port: request.port as u16,
        has_params: request.has_params,
        has_params_camel: request.has_params,
        is_tls: request.is_tls,
        data_sequence: request.data_sequence,
        status_code: i64::from(status.as_u16()),
        response_status: status_text,
        response_headers: response.headers.clone(),
        response_body,
        response_content_type: header_value(response.headers, "content-type"),
        response_length: response.body.len() as i64,
        duration,
        modified_request: None,
        modified_response: None,
        decoded_body_base64: None,
        decoded_by: Vec::new(),
        body_decoded: false,
    }
}

pub fn request_dto(data: &RequestInsert, id: i64, sequence: i64) -> RequestDto {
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
        listen_port: data.listen_port,
        status_code: 0,
        date_time: timestamp.clone(),
        response_length: 0,
        has_response: false,
        has_params: data.has_params,
        has_body_params: data.has_body_params,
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
        source: data.source.clone(),
        logger_captured: data.logger_captured,
    }
}

pub fn traffic_path(path: &str, query: Option<&str>) -> String {
    match query {
        Some(query) if !query.is_empty() => format!("{path}?{query}"),
        _ => path.to_string(),
    }
}

pub fn file_extension(path: &str) -> Option<String> {
    let name = path.rsplit('/').next()?;
    let (_, extension) = name.rsplit_once('.')?;
    if extension.is_empty() {
        None
    } else {
        Some(extension.to_string())
    }
}

pub fn non_empty(value: String) -> Option<String> {
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

pub fn error_response(status: StatusCode) -> Response<Body> {
    Response::builder()
        .status(status)
        .body(Body::from(
            status.canonical_reason().unwrap_or("Proxy error"),
        ))
        .expect("failed to build proxy error response")
}

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

#[cfg(test)]
#[path = "meta_tests.rs"]
mod tests;
