use super::{extract_all, form_value, is_session_keyword};
use crate::session::parse::parse_raw_http;

fn parse(raw: &str) -> crate::session::parse::ParsedRequest {
    parse_raw_http(raw).expect("raw request should parse")
}

fn candidate<'a>(candidates: &'a [super::CandidateField], name: &str) -> &'a super::CandidateField {
    candidates
        .iter()
        .find(|candidate| candidate.name == name)
        .unwrap_or_else(|| panic!("candidate {name} missing: {candidates:?}"))
}

#[test]
fn keyword_detection_matches_reference_patterns() {
    assert!(is_session_keyword("Authorization"));
    assert!(is_session_keyword("X-CSRF-Token"));
    assert!(is_session_keyword("JSESSIONID"));
    assert!(is_session_keyword("access_token"));
    assert!(is_session_keyword("api-key"));
    assert!(!is_session_keyword("Content-Type"));
}

#[test]
fn extracts_headers_skipping_common_ones() {
    let request = parse(
        "GET / HTTP/1.1\r\nHost: a.test\r\nUser-Agent: ua\r\nCookie: sid=1\r\nX-Trace: t\r\n\r\n",
    );
    let candidates = extract_all(&request);
    assert_eq!(candidates.len(), 2);
    assert_eq!(candidate(&candidates, "Cookie").value, "sid=1");
    assert!(candidate(&candidates, "Cookie").auto_selected);
    assert!(!candidate(&candidates, "X-Trace").auto_selected);
}

#[test]
fn extracts_json_two_levels_of_strings() {
    let body = r#"{"token":"t1","nested":{"sessionId":"s1","deep":{"x":"y"}},"items":[{"id":"a"}],"count":2,"flag":true}"#;
    let request = parse(&format!(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: application/json\r\n\r\n{body}"
    ));
    let candidates = extract_all(&request);
    assert_eq!(candidate(&candidates, "token").expression, "token");
    assert_eq!(
        candidate(&candidates, "sessionId").expression,
        "nested.sessionId"
    );
    assert!(candidates.iter().all(|candidate| candidate.name != "x"));
    assert!(candidates.iter().all(|candidate| candidate.name != "id"));
    assert!(candidates.iter().all(|candidate| candidate.name != "count"));
}

#[test]
fn extracts_json_object_items_from_root_array() {
    let request = parse(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: application/json\r\n\r\n[{\"id\":\"a\"},\"raw\"]",
    );
    let candidates = extract_all(&request);
    assert_eq!(candidate(&candidates, "id").expression, "[0].id");
    assert_eq!(candidate(&candidates, "[1]").value, "raw");
}

#[test]
fn extracts_xml_attributes_and_leaf_text() {
    let body = "<root id=\"r\"><auth>abc</auth><empty/></root>";
    let request = parse(&format!(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: text/xml\r\n\r\n{body}"
    ));
    let candidates = extract_all(&request);
    assert_eq!(candidate(&candidates, "root@id").expression, "/root/@id");
    assert_eq!(candidate(&candidates, "auth").expression, "/root/auth");
    assert_eq!(candidate(&candidates, "auth").value, "abc");
    assert!(candidates.iter().all(|candidate| candidate.name != "empty"));
}

#[test]
fn xml_stops_below_second_level() {
    let body = "<root><auth><token>abc</token></auth></root>";
    let request = parse(&format!(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: text/xml\r\n\r\n{body}"
    ));
    let candidates = extract_all(&request);
    assert!(candidates.iter().all(|candidate| candidate.name != "token"));
}

#[test]
fn extracts_urlencoded_pairs_with_decoding() {
    let request = parse(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: application/x-www-form-urlencoded\r\n\r\nuser=a&token=ab%2Bc+d",
    );
    let candidates = extract_all(&request);
    assert_eq!(candidate(&candidates, "user").value, "a");
    assert_eq!(candidate(&candidates, "token").value, "ab+c d");
    assert_eq!(
        form_value("a=1&token=x%26y", "token").as_deref(),
        Some("x&y")
    );
}

#[test]
fn extracts_multipart_parts() {
    let body = "--b\r\nContent-Disposition: form-data; name=\"token\"\r\n\r\nabc\r\n--b\r\nContent-Disposition: form-data; name=\"user\"\r\n\r\nbob\r\n--b--\r\n";
    let request = parse(&format!(
        "POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: multipart/form-data; boundary=b\r\n\r\n{body}"
    ));
    let candidates = extract_all(&request);
    assert_eq!(candidate(&candidates, "token").value, "abc");
    assert_eq!(candidate(&candidates, "user").value, "bob");
}

#[test]
fn skips_body_without_matching_content_type() {
    let request =
        parse("POST / HTTP/1.1\r\nHost: a.test\r\nContent-Type: text/plain\r\n\r\ntoken=abc");
    assert!(extract_all(&request).is_empty());
}
