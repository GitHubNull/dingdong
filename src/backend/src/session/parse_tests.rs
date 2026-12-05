use super::{parse_raw_http, ParsedRequest};

fn parsed(raw: &str) -> ParsedRequest {
    parse_raw_http(raw).expect("raw request should parse")
}

#[test]
fn parses_basic_request() {
    let request =
        parsed("GET /api/users?page=1 HTTP/1.1\r\nHost: example.com:8080\r\nAccept: */*\r\n\r\n");
    assert_eq!(request.header("host"), Some("example.com:8080"));
    assert_eq!(request.body, "");
}

#[test]
fn parses_body_after_blank_line() {
    let request = parsed(
        "POST /login HTTP/1.1\r\nHost: a.test\r\nContent-Type: application/json\r\n\r\n{\"user\":\"x\"}\r\n",
    );
    assert_eq!(request.body, "{\"user\":\"x\"}\n");
}

#[test]
fn accepts_lf_only_and_missing_protocol() {
    let request = parsed("GET / HTTP/9\nHost: a.test");
    assert_eq!(request.header("host"), Some("a.test"));

    let request = parsed("GET /x\r\nHost: a.test");
    assert_eq!(request.body, "");
}

#[test]
fn rejects_missing_host_unknown_method_and_empty() {
    assert!(parse_raw_http("").is_err());
    assert!(parse_raw_http("GET / HTTP/1.1\r\nAccept: */*\r\n\r\n").is_err());
    assert!(parse_raw_http("FETCH / HTTP/1.1\r\nHost: a.test\r\n\r\n").is_err());
    assert!(parse_raw_http("just-one-line").is_err());
}

#[test]
fn accepts_lowercase_method() {
    assert!(parse_raw_http("post /a HTTP/1.1\r\nHost: a.test\r\n\r\n").is_ok());
}

#[test]
fn host_name_strips_port_and_lowercases() {
    assert_eq!(
        parsed("GET / HTTP/1.1\r\nHost: Example.COM:8443\r\n\r\n").host_name(),
        "example.com"
    );
    assert_eq!(
        parsed("GET / HTTP/1.1\r\nHost: [::1]:8080\r\n\r\n").host_name(),
        "::1"
    );
    assert_eq!(
        parsed("GET / HTTP/1.1\r\nHost: plain.test\r\n\r\n").host_name(),
        "plain.test"
    );
}

#[test]
fn detects_content_types() {
    let json = parsed(
        "POST / HTTP/1.1\r\nHost: a\r\nContent-Type: application/json; charset=utf-8\r\n\r\n{}",
    );
    assert!(json.is_json());
    assert!(!json.is_xml());

    let form = parsed(
        "POST / HTTP/1.1\r\nHost: a\r\nContent-Type: application/x-www-form-urlencoded\r\n\r\na=1",
    );
    assert!(form.is_form_urlencoded());

    let multipart = parsed(
        "POST / HTTP/1.1\r\nHost: a\r\nContent-Type: multipart/form-data; boundary=xyz\r\n\r\n--xyz--",
    );
    assert!(multipart.is_multipart());

    let xml = parsed("POST / HTTP/1.1\r\nHost: a\r\nContent-Type: text/xml\r\n\r\n<a/>");
    assert!(xml.is_xml());
}

#[test]
fn ignores_malformed_header_lines() {
    let request = parsed("GET / HTTP/1.1\r\nHost: a.test\r\nnonsense\r\nA: b\r\n\r\n");
    assert_eq!(request.header("a"), Some("b"));
    assert_eq!(request.headers.len(), 2);
}
