//! request.rs 单测（移植 TurboHammer `src/engine/request_test.go` 要点）。

use super::request::{origin_form, parse_raw_request, split_host_port, HammerRequest};

fn parse(raw: &str) -> HammerRequest {
    // 与 Go ParseRequest 相同的字段切分：请求行 / 头 / 正文。
    let bytes = raw.as_bytes();
    let header_end = find_header_end(bytes).expect("headers terminated");
    let head = String::from_utf8_lossy(&bytes[..header_end]);
    let mut lines = head.split("\r\n");
    let request_line = lines.next().unwrap_or("");
    let mut parts = request_line.splitn(3, ' ');
    let method = parts.next().unwrap_or("").to_string();
    let url = parts.next().unwrap_or("").to_string();
    let mut headers = Vec::new();
    for line in lines {
        if line.is_empty() {
            continue;
        }
        if let Some((k, v)) = line.split_once(':') {
            headers.push((k.trim().to_string(), v.trim().to_string()));
        }
    }
    let body = bytes[header_end + 4..].to_vec();
    HammerRequest {
        method,
        url,
        headers,
        body,
        raw: raw.to_string(),
    }
}

fn find_header_end(bytes: &[u8]) -> Option<usize> {
    bytes.windows(4).position(|window| window == b"\r\n\r\n")
}

#[test]
fn parses_request_line_headers_and_body() {
    let req =
        parse("POST /api/coupon?a=1 HTTP/1.1\r\nHost: example.com\r\nX-Test: v\r\n\r\nbody=1");
    assert_eq!(req.method, "POST");
    assert_eq!(req.url, "/api/coupon?a=1");
    assert_eq!(
        req.headers[0],
        ("Host".to_string(), "example.com".to_string())
    );
    assert_eq!(req.headers[1], ("X-Test".to_string(), "v".to_string()));
    assert_eq!(req.body, b"body=1");
}

#[test]
fn set_parameter_replaces_existing_and_keeps_others() {
    // 对标 Go url.Values.Encode()：整串按键重排。
    let mut req = parse("GET /path?a=1&coupon=old&b=2 HTTP/1.1\r\nHost: h\r\n\r\n");
    req.set_parameter("coupon", "new");
    assert_eq!(req.url, "/path?a=1&b=2&coupon=new");
    req.set_parameter("c", "x y");
    assert_eq!(req.url, "/path?a=1&b=2&c=x+y&coupon=new");
}

#[test]
fn set_header_replaces_case_insensitively() {
    let mut req = parse("GET / HTTP/1.1\r\nHost: h\r\nX-A: 1\r\n\r\n");
    req.set_header("x-a", "2");
    let matches: Vec<_> = req
        .headers
        .iter()
        .filter(|(k, _)| k.eq_ignore_ascii_case("x-a"))
        .collect();
    assert_eq!(matches.len(), 1);
    assert_eq!(matches[0].1, "2");
}

#[test]
fn wire_bytes_adds_content_length_for_body() {
    let req = parse("POST /submit HTTP/1.1\r\nHost: example.com\r\n\r\nabcdef");
    let wire = req.to_wire_bytes("example.com");
    let text = String::from_utf8_lossy(&wire);
    assert!(text.starts_with("POST /submit HTTP/1.1\r\nHost: example.com\r\n"));
    assert!(text.contains("Content-Length: 6\r\n"));
    assert!(text.ends_with("\r\n\r\nabcdef"));
}

#[test]
fn wire_bytes_keeps_explicit_content_length_and_strips_duplicate() {
    let req = parse("POST / HTTP/1.1\r\nHost: h\r\nContent-Length: 3\r\n\r\nabc");
    let text = String::from_utf8_lossy(&req.to_wire_bytes("h")).to_string();
    assert_eq!(text.matches("Content-Length").count(), 1);
    assert!(text.contains("Content-Length: 3\r\n"));
}

#[test]
fn wire_bytes_uses_origin_form_for_absolute_url() {
    let mut req = parse("GET https://example.com/a?b=1 HTTP/1.1\r\nHost: example.com\r\n\r\n");
    req.url = "https://example.com/a?b=1".to_string();
    let wire = req.to_wire_bytes("example.com");
    let text = String::from_utf8_lossy(&wire);
    assert!(text.starts_with("GET /a?b=1 HTTP/1.1\r\n"));
}

#[test]
fn origin_form_handles_missing_path_and_relative() {
    assert_eq!(origin_form("http://example.com"), "/");
    assert_eq!(origin_form("https://example.com/x"), "/x");
    assert_eq!(origin_form("/raw?y=2"), "/raw?y=2");
}

#[test]
fn split_host_port_parses_common_forms() {
    assert_eq!(
        split_host_port("example.com:8443"),
        ("example.com".to_string(), Some(8443))
    );
    assert_eq!(
        split_host_port("example.com"),
        ("example.com".to_string(), None)
    );
    assert_eq!(
        split_host_port("[::1]:8080"),
        ("::1".to_string(), Some(8080))
    );
}

#[test]
fn parse_raw_request_lf_only_terminator_at_end_without_body() {
    // CodeMirror/前端 v-model 会把 \r\n 规范为 \n：裸 \n\n 结尾且无正文时
    // 曾触发 header_end+4 越界 panic（调试桥连接被直接断开）。
    let req = parse_raw_request(
        "POST /apply?code=RACE2026 HTTP/1.1\nHost: 192.168.31.206:5000\nContent-Length: 0\n\n",
    )
    .expect("parse lf-only request");
    assert_eq!(req.method, "POST");
    assert_eq!(req.url, "/apply?code=RACE2026");
    assert!(req.body.is_empty());
    assert!(req
        .headers
        .iter()
        .any(|(k, _)| k.eq_ignore_ascii_case("host")));
}

#[test]
fn parse_raw_request_crlf_terminator_with_body() {
    let req = parse_raw_request("POST /upload HTTP/1.1\r\nHost: example.com\r\n\r\nabc")
        .expect("parse crlf request");
    assert_eq!(req.body, b"abc");
}
