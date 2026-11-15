use std::collections::HashMap;

use super::*;

#[test]
fn extracts_query_form_and_json_params() {
    let url = "https://example.com/api?q=hello&page=2";
    let form = b"user=alice&role=admin";
    let pairs = param_pairs(url, "application/x-www-form-urlencoded", form);
    assert!(pairs.contains(&("q".to_string(), "hello".to_string())));
    assert!(pairs.contains(&("page".to_string(), "2".to_string())));
    assert!(pairs.contains(&("user".to_string(), "alice".to_string())));
    assert!(pairs.contains(&("role".to_string(), "admin".to_string())));

    let json = br#"{"name":"bob","nested":{"id":7},"items":[{"x":true}]}"#;
    let pairs = param_pairs("https://example.com/", "application/json", json);
    assert!(pairs.contains(&("name".to_string(), "bob".to_string())));
    assert!(pairs.contains(&("nested.id".to_string(), "7".to_string())));
    assert!(pairs.contains(&("items[0].x".to_string(), "true".to_string())));
}

#[test]
fn extracts_multipart_fields_preserving_boundary_case() {
    let body = b"--AaB03x\r\nContent-Disposition: form-data; name=\"field\"\r\n\r\nvalue\r\n--AaB03x--\r\n";
    let pairs = param_pairs(
        "https://example.com/",
        "multipart/form-data; boundary=AaB03x",
        body,
    );
    assert_eq!(pairs, vec![("field".to_string(), "value".to_string())]);
}

#[test]
fn extracts_cookies_headers_and_extension() {
    let headers = HashMap::from([
        ("Cookie".to_string(), "sid=abc; theme=dark".to_string()),
        ("X-Test".to_string(), "one".to_string()),
    ]);
    assert_eq!(cookie_values(&headers, false), vec!["sid", "theme"]);
    assert_eq!(cookie_values(&headers, true), vec!["abc", "dark"]);
    assert!(header_lines(&headers).contains(&"X-Test: one".to_string()));
    assert_eq!(
        file_extension("https://example.com/a/b.js?v=1"),
        "js".to_string()
    );
    assert_eq!(file_extension("https://example.com/a/b"), "");
}
