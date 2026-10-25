use std::collections::HashMap;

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
    if let Some(new_body) = &modifications.body {
        *body = new_body.as_bytes().to_vec();
        changed = true;
    }
    if changed {
        parts.headers.remove(header::CONTENT_LENGTH);
        parts.headers.remove(header::TRANSFER_ENCODING);
    }
    changed
}

pub fn apply_response_modifications(
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
    modifications: &ModifiedResponse,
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
        parts.headers.remove(header::CONTENT_LENGTH);
        parts.headers.remove(header::TRANSFER_ENCODING);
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
        response_length: 0,
        duration: 0,
        modified_request: None,
        modified_response: None,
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
mod tests {
    use super::*;
    use http::{Request, Response};

    #[test]
    fn applies_request_modifications() {
        let request = Request::builder()
            .method("GET")
            .uri("http://example.com/a")
            .header("x-test", "1")
            .body(())
            .unwrap();
        let (mut parts, ()) = request.into_parts();
        let mut body = b"old".to_vec();
        let modifications = ModifiedRequest {
            method: Some("POST".to_string()),
            url: Some("http://other.com/b".to_string()),
            headers: Some(HashMap::from([(
                "content-type".to_string(),
                "text/plain".to_string(),
            )])),
            body: Some("new".to_string()),
            content_type: None,
        };

        assert!(apply_request_modifications(
            &mut parts,
            &mut body,
            &modifications
        ));
        assert_eq!(parts.method.as_str(), "POST");
        assert_eq!(parts.uri.to_string(), "http://other.com/b");
        assert_eq!(body, b"new");
        assert_eq!(parts.headers.get("content-type").unwrap(), "text/plain");
        assert!(parts.headers.get(header::CONTENT_LENGTH).is_none());
    }

    #[test]
    fn applies_response_modifications() {
        let response = Response::builder()
            .status(StatusCode::OK)
            .header("x-test", "1")
            .body(())
            .unwrap();
        let (mut parts, ()) = response.into_parts();
        let mut body = b"old".to_vec();
        let modifications = ModifiedResponse {
            status_code: Some(418),
            status: None,
            headers: Some(HashMap::from([(
                "content-type".to_string(),
                "text/plain".to_string(),
            )])),
            body: Some("new".to_string()),
            content_type: None,
        };

        assert!(apply_response_modifications(
            &mut parts,
            &mut body,
            &modifications
        ));
        assert_eq!(parts.status.as_u16(), 418);
        assert_eq!(body, b"new");
        assert_eq!(parts.headers.get("content-type").unwrap(), "text/plain");
        assert!(parts.headers.get(header::CONTENT_LENGTH).is_none());
    }
}
