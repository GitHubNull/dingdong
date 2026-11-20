use super::super::config::ResponseMods;
use super::*;

fn mods() -> ResponseMods {
    ResponseMods::default()
}

fn res_parts(content_type: &str) -> http::response::Parts {
    let mut response = http::Response::builder().status(200).body(()).unwrap();
    if !content_type.is_empty() {
        response
            .headers_mut()
            .insert("content-type", content_type.parse().unwrap());
    }
    response.into_parts().0
}

fn run(mods: &ResponseMods, parts: &mut http::response::Parts, body: &mut Vec<u8>) -> bool {
    apply_response_mods(mods, parts, body)
}

#[test]
fn unhide_hidden_form_fields() {
    let mut m = mods();
    m.unhide_hidden_form_fields = true;
    let mut parts = res_parts("text/html");
    let mut body =
        b"<html><body><input type=\"hidden\" name=\"tok\" value=\"1\"></body></html>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(html.contains("type=\"text\""), "html: {html}");
    assert!(html.contains("name=\"tok\""));
}

#[test]
fn highlight_appends_style() {
    let mut m = mods();
    m.unhide_hidden_form_fields = true;
    m.highlight_unhidden_fields = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<input type=\"hidden\" name=\"a\">".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(html.contains("#ff6600"), "html: {html}");
}

#[test]
fn highlight_preserves_existing_style() {
    let mut m = mods();
    m.unhide_hidden_form_fields = true;
    m.highlight_unhidden_fields = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<input type=\"hidden\" style=\"color: red\">".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(html.contains("color: red"), "html: {html}");
    assert!(html.contains("#ff6600"), "html: {html}");
}

#[test]
fn enable_disabled_form_fields() {
    let mut m = mods();
    m.enable_disabled_form_fields = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<input disabled value=\"1\"><button disabled>Go</button>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("disabled"), "html: {html}");
}

#[test]
fn remove_input_length_limits() {
    let mut m = mods();
    m.remove_input_length_limits = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<input maxlength=\"5\" name=\"x\">".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("maxlength"), "html: {html}");
}

#[test]
fn remove_js_form_validation() {
    let mut m = mods();
    m.remove_js_form_validation = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<form onsubmit=\"return check()\"><input onclick=\"f()\"></form>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("onsubmit"), "html: {html}");
    assert!(!html.contains("onclick"), "html: {html}");
    assert!(html.contains("novalidate"), "html: {html}");
}

#[test]
fn remove_all_javascript() {
    let mut m = mods();
    m.remove_all_javascript = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<html><head><script src=\"x.js\"></script></head><body><p>ok</p><script>alert(1)</script></body></html>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("<script"), "html: {html}");
    assert!(html.contains("<p>ok</p>"), "html: {html}");
}

#[test]
fn remove_object_tags() {
    let mut m = mods();
    m.remove_object_tags = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<body><object data=\"x.swf\"></object><p>ok</p></body>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("<object"), "html: {html}");
    assert!(html.contains("<p>ok</p>"), "html: {html}");
}

#[test]
fn convert_https_links_to_http() {
    let mut m = mods();
    m.convert_https_links_to_http = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<a href=\"https://a.com/x\">l</a><img src=\"https://b.com/i\"><form action=\"https://c.com/\"></form>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(html.contains("href=\"http://a.com/x\""), "html: {html}");
    assert!(html.contains("src=\"http://b.com/i\""), "html: {html}");
    assert!(html.contains("action=\"http://c.com/\""), "html: {html}");
}

#[test]
fn remove_secure_cookie_flag_from_headers() {
    let mut m = mods();
    m.remove_secure_cookie_flag = true;
    let mut parts = res_parts("application/json");
    let mut body = b"{\"a\":1}".to_vec();
    parts.headers.append(
        "set-cookie",
        "session=abc; Path=/; Secure; HttpOnly".parse().unwrap(),
    );
    parts
        .headers
        .append("set-cookie", "other=1; Secure".parse().unwrap());
    assert!(run(&m, &mut parts, &mut body));
    let values: Vec<String> = parts
        .headers
        .get_all("set-cookie")
        .iter()
        .map(|value| value.to_str().unwrap().to_string())
        .collect();
    assert_eq!(values.len(), 2);
    assert!(values[0].contains("session=abc"), "values: {values:?}");
    assert!(
        !values[0].to_lowercase().contains("secure"),
        "values: {values:?}"
    );
    assert!(
        !values[1].to_lowercase().contains("secure"),
        "values: {values:?}"
    );
}

#[test]
fn secure_cookie_flag_case_insensitive() {
    let mut m = mods();
    m.remove_secure_cookie_flag = true;
    let mut parts = res_parts("");
    let mut body = Vec::new();
    parts
        .headers
        .append("set-cookie", "a=1; SECURE".parse().unwrap());
    assert!(run(&m, &mut parts, &mut body));
    let value = parts.headers.get("set-cookie").unwrap().to_str().unwrap();
    assert!(!value.to_lowercase().contains("secure"), "value: {value}");
}

#[test]
fn non_html_body_untouched() {
    let mut m = mods();
    m.unhide_hidden_form_fields = true;
    m.remove_all_javascript = true;
    let mut parts = res_parts("application/json");
    let mut body = b"{\"type\":\"hidden\"}".to_vec();
    assert!(!run(&m, &mut parts, &mut body));
    assert_eq!(body, b"{\"type\":\"hidden\"}".to_vec());
}

#[test]
fn html_with_charset_matches() {
    let mut m = mods();
    m.remove_object_tags = true;
    let mut parts = res_parts("text/html; charset=utf-8");
    let mut body = b"<object data=\"x\"></object>".to_vec();
    assert!(run(&m, &mut parts, &mut body));
}

#[test]
fn all_mods_combine() {
    let m = ResponseMods {
        unhide_hidden_form_fields: true,
        highlight_unhidden_fields: true,
        enable_disabled_form_fields: true,
        remove_input_length_limits: true,
        remove_js_form_validation: true,
        remove_all_javascript: true,
        remove_object_tags: true,
        convert_https_links_to_http: true,
        remove_secure_cookie_flag: true,
    };
    let mut parts = res_parts("text/html");
    parts
        .headers
        .append("set-cookie", "s=1; Secure".parse().unwrap());
    let mut body = b"<html><head><script>1</script></head><body>\
        <form action=\"https://x.com/\" onsubmit=\"return false()\">\
        <input type=\"hidden\" disabled maxlength=\"3\" name=\"t\">\
        </form><object data=\"o\"></object></body></html>"
        .to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("<script"), "html: {html}");
    assert!(!html.contains("onsubmit"), "html: {html}");
    assert!(!html.contains("disabled"), "html: {html}");
    assert!(!html.contains("maxlength"), "html: {html}");
    assert!(!html.contains("<object"), "html: {html}");
    assert!(html.contains("type=\"text\""), "html: {html}");
    assert!(html.contains("action=\"http://x.com/\""), "html: {html}");
    let cookie = parts.headers.get("set-cookie").unwrap().to_str().unwrap();
    assert!(
        !cookie.to_lowercase().contains("secure"),
        "cookie: {cookie}"
    );
}

#[test]
fn gzip_encoded_html_is_decoded_modified_and_reencoded() {
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    let original = b"<html><body><script>1</script><p>ok</p></body></html>";
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(original).unwrap();
    let compressed = encoder.finish().unwrap();

    let mut m = mods();
    m.remove_all_javascript = true;
    let mut parts = res_parts("text/html");
    parts
        .headers
        .insert("content-encoding", "gzip".parse().unwrap());
    let mut body = compressed.clone();
    assert!(run(&m, &mut parts, &mut body));

    // 重编码后仍可解压且内容已改写
    let decoded = decode_body(&body, "gzip");
    let html = String::from_utf8(decoded).unwrap();
    assert!(!html.contains("<script"), "html: {html}");
    assert!(html.contains("<p>ok</p>"), "html: {html}");
}

#[test]
fn zstd_encoded_html_roundtrip() {
    let original = b"<html><body><object data=\"x\"></object></body></html>";
    let compressed = zstd::stream::encode_all(&original[..], 3).unwrap();

    let mut m = mods();
    m.remove_object_tags = true;
    let mut parts = res_parts("text/html");
    parts
        .headers
        .insert("content-encoding", "zstd".parse().unwrap());
    let mut body = compressed;
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(decode_body(&body, "zstd")).unwrap();
    assert!(!html.contains("<object"), "html: {html}");
}

#[test]
fn brotli_encoded_html_roundtrip() {
    let original = b"<html><body><script>1</script></body></html>";
    use std::io::Write;
    let mut compressed = Vec::new();
    {
        let mut writer = brotli::CompressorWriter::new(&mut compressed, 4096, 5, 22);
        writer.write_all(original).unwrap();
    }

    let mut m = mods();
    m.remove_all_javascript = true;
    let mut parts = res_parts("text/html");
    parts
        .headers
        .insert("content-encoding", "br".parse().unwrap());
    let mut body = compressed;
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(decode_body(&body, "br")).unwrap();
    assert!(!html.contains("<script"), "html: {html}");
}

#[test]
fn empty_body_is_untouched() {
    let mut m = mods();
    m.remove_all_javascript = true;
    let mut parts = res_parts("text/html");
    let mut body = Vec::new();
    assert!(!run(&m, &mut parts, &mut body));
}

#[test]
fn malformed_html_is_tolerated() {
    let mut m = mods();
    m.remove_all_javascript = true;
    let mut parts = res_parts("text/html");
    let mut body = b"<html><body><script>broken<div><p>text".to_vec();
    assert!(run(&m, &mut parts, &mut body));
    let html = String::from_utf8(body).unwrap();
    assert!(!html.contains("<script"), "html: {html}");
}
