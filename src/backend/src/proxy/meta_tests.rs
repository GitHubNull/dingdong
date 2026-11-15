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
        body_base64: None,
        content_type: None,
    };

    assert!(apply_request_modifications(
        &mut parts,
        &mut body,
        &modifications,
        false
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
        &modifications,
        false
    ));
    assert_eq!(parts.status.as_u16(), 418);
    assert_eq!(body, b"new");
    assert_eq!(parts.headers.get("content-type").unwrap(), "text/plain");
    assert!(parts.headers.get(header::CONTENT_LENGTH).is_none());
}

#[test]
fn capture_dto_contains_request_metadata_without_response() {
    let data = RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: "http://example.com/".to_string(),
        host: "example.com".to_string(),
        path: "/".to_string(),
        query: None,
        headers: HashMap::new(),
        body: b"a=1".to_vec(),
        content_type: Some("application/x-www-form-urlencoded".to_string()),
        timestamp: "2026-10-25T12:00:00.000Z".to_string(),
        port: 80,
        listen_port: Some(8899),
        ip_address: None,
        is_tls: false,
        has_params: false,
        has_body_params: true,
        is_modified: true,
        file_extension: None,
        user_agent: None,
        referrer: None,
        start_time: None,
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured: false,
    };

    let dto = request_dto(&data, 7, 3);
    assert!(dto.has_body_params);
    assert_eq!(dto.listen_port, Some(8899));
    assert!(!dto.has_response);
    assert!(dto.body.is_empty());
}

#[test]
fn content_length_update_option_controls_header() {
    let request = Request::builder()
        .method("POST")
        .uri("http://example.com/a")
        .header("content-length", "3")
        .header("transfer-encoding", "chunked")
        .body(())
        .unwrap();
    let (mut parts, ()) = request.into_parts();
    let mut body = b"old".to_vec();
    let modifications = ModifiedRequest {
        body: Some("new-body".to_string()),
        ..ModifiedRequest::default()
    };
    assert!(apply_request_modifications(
        &mut parts,
        &mut body,
        &modifications,
        true
    ));
    assert_eq!(parts.headers.get("content-length").unwrap(), "8");
    assert!(parts.headers.get(header::TRANSFER_ENCODING).is_none());

    let mut body = b"old".to_vec();
    assert!(apply_request_modifications(
        &mut parts,
        &mut body,
        &modifications,
        false
    ));
    assert!(parts.headers.get("content-length").is_none());

    let response = Response::builder()
        .status(StatusCode::OK)
        .header("content-length", "3")
        .body(())
        .unwrap();
    let (mut parts, ()) = response.into_parts();
    let modifications = ModifiedResponse {
        body: Some(String::new()),
        ..ModifiedResponse::default()
    };
    assert!(apply_response_modifications(
        &mut parts,
        &mut body,
        &modifications,
        true
    ));
    assert_eq!(parts.headers.get("content-length").unwrap(), "0");
}

#[test]
fn response_intercept_view_carries_status_and_response_body() {
    let data = RequestInsert {
        project_id: 1,
        method: "POST".to_string(),
        url: "https://example.com/api".to_string(),
        host: "example.com".to_string(),
        path: "/api".to_string(),
        query: None,
        headers: HashMap::from([("cookie".to_string(), "sid=abc".to_string())]),
        body: b"a=1".to_vec(),
        content_type: Some("application/x-www-form-urlencoded".to_string()),
        timestamp: "2026-11-15T12:00:00.000Z".to_string(),
        port: 443,
        listen_port: Some(8888),
        ip_address: None,
        is_tls: true,
        has_params: false,
        has_body_params: true,
        is_modified: false,
        file_extension: None,
        user_agent: None,
        referrer: None,
        start_time: None,
        end_time: None,
        page_title: None,
        note: None,
        color: None,
        source: "proxy".to_string(),
        logger_captured: false,
    };
    let dto = request_dto(&data, 9, 4);
    let response = Response::builder()
        .status(StatusCode::CREATED)
        .header("content-type", "text/plain")
        .body(())
        .unwrap();
    let (parts, ()) = response.into_parts();
    let response_headers = HashMap::from([("content-type".to_string(), "text/plain".to_string())]);
    let body = b"created".to_vec();
    let view = build_response_intercept_view(
        &dto,
        &dto.headers,
        b"a=1",
        ResponseViewData {
            parts: &parts,
            headers: &response_headers,
            body: &body,
        },
        12,
        "2026-11-15T12:00:01.000Z",
    );
    assert_eq!(view.kind, "response");
    assert_eq!(view.status_code, 201);
    assert_eq!(view.response_status, "201 Created");
    assert_eq!(view.response_body, "created");
    assert_eq!(view.response_content_type, "text/plain");
    assert_eq!(view.response_length, 7);
    assert_eq!(view.body, "a=1");
    assert_eq!(view.duration, 12);
}
