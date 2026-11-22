use super::super::config::MiscConfig;
use super::*;
use flate2::write::GzEncoder;
use flate2::Compression;
use std::io::Write;

fn misc() -> MiscConfig {
    MiscConfig::default()
}

fn req_parts(version: http::Version) -> http::request::Parts {
    let request = http::Request::builder().version(version).body(()).unwrap();
    request.into_parts().0
}

fn res_parts(version: http::Version) -> http::response::Parts {
    let response = http::Response::builder()
        .version(version)
        .status(200)
        .body(())
        .unwrap();
    response.into_parts().0
}

fn gzip(data: &[u8]) -> Vec<u8> {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(data).unwrap();
    encoder.finish().unwrap()
}

#[test]
fn defaults_match_burp() {
    let m = MiscConfig::default();
    assert!(!m.http10_responses_to_client);
    assert!(!m.set_connection_close_on_response);
    assert!(m.set_connection_header_on_requests);
    assert!(m.strip_proxy_headers);
    assert!(m.strip_websocket_extensions);
    assert!(!m.unpack_requests);
    assert!(m.unpack_responses);
    assert!(!m.suppress_error_messages);
    assert!(!m.skip_proxy_history);
    assert!(!m.skip_proxy_history_out_of_scope);
}

#[test]
fn strips_proxy_residue_headers() {
    let m = misc();
    let mut parts = req_parts(http::Version::HTTP_11);
    parts
        .headers
        .insert("proxy-authorization", "Basic abc".parse().unwrap());
    parts
        .headers
        .insert("proxy-connection", "keep-alive".parse().unwrap());
    parts.headers.insert("host", "example.com".parse().unwrap());
    assert!(apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert!(!parts.headers.contains_key("proxy-authorization"));
    assert!(!parts.headers.contains_key("proxy-connection"));
    assert!(parts.headers.contains_key("host"));
}

#[test]
fn disabled_strip_keeps_proxy_headers() {
    let mut m = misc();
    m.strip_proxy_headers = false;
    m.set_connection_header_on_requests = false;
    let mut parts = req_parts(http::Version::HTTP_11);
    parts
        .headers
        .insert("proxy-authorization", "Basic abc".parse().unwrap());
    assert!(!apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert!(parts.headers.contains_key("proxy-authorization"));
}

#[test]
fn adds_connection_header_only_for_http1_without_one() {
    let m = misc();
    let mut parts = req_parts(http::Version::HTTP_11);
    assert!(apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert_eq!(parts.headers.get("connection").unwrap(), "keep-alive");
    // 已有 Connection 头不覆盖。
    let mut parts = req_parts(http::Version::HTTP_11);
    parts.headers.insert("connection", "close".parse().unwrap());
    assert!(!apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert_eq!(parts.headers.get("connection").unwrap(), "close");
    // HTTP/2 不加。
    let mut parts = req_parts(http::Version::HTTP_2);
    assert!(!apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert!(!parts.headers.contains_key("connection"));
}

#[test]
fn connection_keep_alive_not_applied_for_h2() {
    let m = misc();
    let mut parts = req_parts(http::Version::HTTP_2);
    assert!(!apply_request_misc(&m, &mut parts, &mut Vec::new()));
    assert_eq!(parts.version, http::Version::HTTP_2);
    assert!(!parts.headers.contains_key("connection"));
}

#[test]
fn unpacks_request_body_and_syncs_headers() {
    let mut m = misc();
    m.unpack_requests = true;
    let mut parts = req_parts(http::Version::HTTP_11);
    parts
        .headers
        .insert("content-encoding", "gzip".parse().unwrap());
    parts
        .headers
        .insert("content-length", "100".parse().unwrap());
    let mut body = gzip(b"hello dingdong");
    assert!(apply_request_misc(&m, &mut parts, &mut body));
    assert_eq!(body, b"hello dingdong");
    assert!(!parts.headers.contains_key("content-encoding"));
    assert_eq!(parts.headers.get("content-length").unwrap(), "14");
}

#[test]
fn unpack_keeps_broken_body_and_encoding() {
    let mut m = misc();
    m.unpack_requests = true;
    m.set_connection_header_on_requests = false;
    let mut parts = req_parts(http::Version::HTTP_11);
    parts
        .headers
        .insert("content-encoding", "gzip".parse().unwrap());
    let mut body = b"not gzip at all".to_vec();
    assert!(!apply_request_misc(&m, &mut parts, &mut body));
    assert_eq!(body, b"not gzip at all");
    assert!(parts.headers.contains_key("content-encoding"));
}

#[test]
fn unpacks_response_body_and_sets_close_and_version() {
    let mut m = misc();
    m.unpack_responses = false;
    m.set_connection_close_on_response = true;
    m.http10_responses_to_client = true;
    let mut parts = res_parts(http::Version::HTTP_11);
    let mut body = gzip(b"response body");
    assert!(apply_response_misc(&m, &mut parts, &mut body));
    assert_eq!(body, gzip(b"response body"), "unpack 关闭时保持原字节");
    assert_eq!(parts.headers.get("connection").unwrap(), "close");
    assert_eq!(parts.version, http::Version::HTTP_10);
}

#[test]
fn unpacks_response_by_default() {
    let m = misc();
    let mut parts = res_parts(http::Version::HTTP_11);
    parts
        .headers
        .insert("content-encoding", "gzip".parse().unwrap());
    let mut body = gzip(b"plain response");
    assert!(apply_response_misc(&m, &mut parts, &mut body));
    assert_eq!(body, b"plain response");
    assert!(!parts.headers.contains_key("content-encoding"));
}

#[test]
fn response_http10_skipped_for_h2() {
    let mut m = misc();
    m.http10_responses_to_client = true;
    let mut parts = res_parts(http::Version::HTTP_2);
    assert!(!apply_response_misc(&m, &mut parts, &mut Vec::new()));
    assert_eq!(parts.version, http::Version::HTTP_2);
}

#[test]
fn error_response_suppresses_or_describes() {
    let suppressed = proxy_error_response(true, "boom");
    assert_eq!(suppressed.status(), StatusCode::BAD_GATEWAY);
    assert!(!suppressed.headers().contains_key("content-type"));

    let detailed = proxy_error_response(false, "boom<&>");
    assert_eq!(detailed.status(), StatusCode::BAD_GATEWAY);
    assert!(detailed.headers().contains_key("content-type"));
}

#[test]
fn old_yaml_without_misc_field_loads_defaults() {
    let yaml = "version: 1\nhttpRules: []\n";
    let config: super::super::config::ProxyAutoConfig = serde_yaml::from_str(yaml).unwrap();
    assert_eq!(config.misc, MiscConfig::default());
}
