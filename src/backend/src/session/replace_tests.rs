use std::collections::HashMap;

use super::{apply_session, extract_boundary, replace_form_field};
use crate::session::model::{SessionField, SessionLocation, UserSession};

fn headers(pairs: &[(&str, &str)]) -> HashMap<String, String> {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn field(name: &str, value: &str, location: SessionLocation, path: &str) -> SessionField {
    SessionField {
        name: name.to_string(),
        value: value.to_string(),
        location,
        path: path.to_string(),
    }
}

fn session(fields: Vec<SessionField>) -> UserSession {
    UserSession {
        id: "s1".to_string(),
        name: "测试会话".to_string(),
        description: String::new(),
        group: String::new(),
        enabled: true,
        active: true,
        fields,
    }
}

#[test]
fn header_updates_existing_key_ignoring_case() {
    let mut map = headers(&[("authorization", "old"), ("accept", "*/*")]);
    let applied = apply_session(
        &session(vec![field(
            "Authorization",
            "new",
            SessionLocation::Header,
            "",
        )]),
        &mut map,
        &mut Vec::new(),
    );
    assert_eq!(applied, 1);
    assert_eq!(map.len(), 2);
    assert_eq!(map.get("authorization").unwrap(), "new");
}

#[test]
fn header_adds_when_missing() {
    let mut map = headers(&[("accept", "*/*")]);
    apply_session(
        &session(vec![field("X-Token", "t", SessionLocation::Header, "")]),
        &mut map,
        &mut Vec::new(),
    );
    assert_eq!(map.get("X-Token").unwrap(), "t");
}

#[test]
fn json_body_replaces_by_path() {
    let mut map = headers(&[("Content-Type", "application/json; charset=utf-8")]);
    let mut body = br#"{"user":{"token":"old"},"keep":1}"#.to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyJson,
            "user.token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 1);
    assert_eq!(
        serde_json::from_slice::<serde_json::Value>(&body).unwrap(),
        serde_json::json!({"user": {"token": "new"}, "keep": 1})
    );
}

#[test]
fn json_skipped_for_other_content_type() {
    let mut map = headers(&[("Content-Type", "text/plain")]);
    let mut body = br#"{"token":"old"}"#.to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyJson,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 0);
    assert_eq!(body, br#"{"token":"old"}"#);
}

#[test]
fn xml_body_replaces_by_xpath() {
    let mut map = headers(&[("Content-Type", "text/xml")]);
    let mut body = b"<root><token>old</token></root>".to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyXml,
            "/root/token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 1);
    assert_eq!(body, b"<root><token>new</token></root>");
}

#[test]
fn xml_body_replaces_by_bare_dotted_path() {
    let mut map = headers(&[("Content-Type", "application/xml")]);
    let mut body = b"<user><id>1</id><token>old</token></user>".to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyXml,
            "user.token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 1);
    assert_eq!(body, b"<user><id>1</id><token>new</token></user>");
}

#[test]
fn urlencoded_replaces_and_appends() {
    let mut map = headers(&[("Content-Type", "application/x-www-form-urlencoded")]);
    let mut body = b"a=1&token=old&b=2".to_vec();
    apply_session(
        &session(vec![field(
            "token",
            "n w&x",
            SessionLocation::BodyUrlencoded,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(body, b"a=1&token=n+w%26x&b=2");

    let mut body = b"a=1".to_vec();
    apply_session(
        &session(vec![field(
            "token",
            "t",
            SessionLocation::BodyUrlencoded,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(body, b"a=1&token=t");
}

#[test]
fn urlencoded_matches_raw_names_only() {
    assert_eq!(
        replace_form_field("to%6Ben=old", "token", "t"),
        "to%6Ben=old&token=t"
    );
}

#[test]
fn multipart_replaces_existing_part() {
    let mut map = headers(&[("Content-Type", "multipart/form-data; boundary=X")]);
    let mut body = concat!(
        "--X\r\nContent-Disposition: form-data; name=\"token\"\r\n\r\nold\r\n",
        "--X\r\nContent-Disposition: form-data; name=\"other\"\r\n\r\no\r\n",
        "--X--\r\n"
    )
    .as_bytes()
    .to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyForm,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    let text = String::from_utf8(body).unwrap();
    assert_eq!(applied, 1);
    assert!(text.contains("name=\"token\"\r\n\r\nnew\r\n"), "{text}");
    assert!(text.contains("name=\"other\"\r\n\r\no\r\n"), "{text}");
    assert!(text.starts_with("--X\r\n"), "{text}");
    assert!(text.ends_with("--X--\r\n"), "{text}");
}

#[test]
fn multipart_appends_missing_part() {
    let mut map = headers(&[("Content-Type", "multipart/form-data; boundary=X")]);
    let mut body = concat!(
        "--X\r\nContent-Disposition: form-data; name=\"other\"\r\n\r\no\r\n",
        "--X--\r\n"
    )
    .as_bytes()
    .to_vec();
    apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyForm,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    let text = String::from_utf8(body).unwrap();
    assert!(
        text.contains("--X\r\nContent-Disposition: form-data; name=\"token\"\r\n\r\nnew\r\n--X--"),
        "{text}"
    );
}

#[test]
fn form_location_falls_back_to_urlencoded() {
    let mut map = headers(&[("Content-Type", "application/x-www-form-urlencoded")]);
    let mut body = b"token=old".to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyForm,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 1);
    assert_eq!(body, b"token=new");
}

#[test]
fn empty_value_is_skipped() {
    let mut map = headers(&[("token", "old")]);
    let applied = apply_session(
        &session(vec![field("token", "", SessionLocation::Header, "")]),
        &mut map,
        &mut Vec::new(),
    );
    assert_eq!(applied, 0);
    assert_eq!(map.get("token").unwrap(), "old");
}

#[test]
fn multipart_without_boundary_is_skipped() {
    let mut map = headers(&[("Content-Type", "multipart/form-data")]);
    let mut body = b"--X--\r\n".to_vec();
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyForm,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 0);
    assert_eq!(body, b"--X--\r\n");
}

#[test]
fn non_utf8_body_is_left_untouched() {
    let mut map = headers(&[("Content-Type", "application/json")]);
    let mut body = vec![0xff, 0xfe, b'{', b'}'];
    let applied = apply_session(
        &session(vec![field(
            "token",
            "new",
            SessionLocation::BodyJson,
            "token",
        )]),
        &mut map,
        &mut body,
    );
    assert_eq!(applied, 0);
    assert_eq!(body, vec![0xff, 0xfe, b'{', b'}']);
}

#[test]
fn extracts_quoted_and_plain_boundaries() {
    assert_eq!(
        extract_boundary("multipart/form-data; boundary=\"----Q\"; charset=utf-8").unwrap(),
        "----Q"
    );
    assert_eq!(
        extract_boundary("multipart/form-data; boundary=abc123").unwrap(),
        "abc123"
    );
    assert!(extract_boundary("multipart/form-data").is_none());
    assert!(extract_boundary("multipart/form-data; boundary=").is_none());
}
