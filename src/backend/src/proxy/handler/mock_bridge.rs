use hudsucker::hyper::header::{HeaderValue, CONTENT_LENGTH, HOST, TRANSFER_ENCODING};
use hudsucker::hyper::{Response, StatusCode};
use hudsucker::Body;

use crate::mock::MockPayload;

/// Mock 转发：仅改写上游 scheme/authority/Host，历史 URL 保持原地址。
pub(super) fn apply_mock_forward(parts: &mut http::request::Parts, authority: &str, use_ssl: bool) {
    let scheme = if use_ssl { "https" } else { "http" };
    let path = parts
        .uri
        .path_and_query()
        .map(|value| value.as_str().to_string())
        .unwrap_or_else(|| "/".to_string());
    match http::Uri::builder()
        .scheme(scheme)
        .authority(authority)
        .path_and_query(path)
        .build()
    {
        Ok(uri) => parts.uri = uri,
        Err(error) => tracing::warn!(%error, %authority, "mock forward URI invalid"),
    }
    if let Ok(value) = HeaderValue::from_str(authority) {
        parts.headers.insert(HOST, value);
    }
}

pub(super) fn mock_response(payload: MockPayload) -> Response<Body> {
    let status = StatusCode::from_u16(payload.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let length = payload.body.len();
    let mut response = Response::new(Body::from(payload.body));
    *response.status_mut() = status;
    let headers = response.headers_mut();
    for (name, value) in payload.headers {
        let (Ok(name), Ok(value)) = (
            http::header::HeaderName::from_bytes(name.as_bytes()),
            HeaderValue::from_str(&value),
        ) else {
            continue;
        };
        headers.insert(name, value);
    }
    headers.remove(TRANSFER_ENCODING);
    headers.insert(CONTENT_LENGTH, HeaderValue::from(length));
    response
}
