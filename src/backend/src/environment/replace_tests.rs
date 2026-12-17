use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;

use crate::environment::model::{EnvVariable, EnvironmentConfig};
use crate::environment::service::{EnvChannel, EnvironmentService};
use crate::environment::store::EnvironmentStore;

use super::*;

fn temp_service(config: &EnvironmentConfig) -> (tempfile::TempDir, Arc<EnvironmentService>) {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("environment.yaml");
    std::fs::write(&path, serde_yaml::to_string(config).unwrap()).unwrap();
    let store = EnvironmentStore::new(&path, None);
    let service = Arc::new(EnvironmentService::new(
        Some(store),
        temp.path().join("cache"),
        None,
    ));
    (temp, service)
}

fn config_with(variables: Vec<EnvVariable>) -> EnvironmentConfig {
    let mut config = EnvironmentConfig {
        variables,
        ..Default::default()
    };
    config.normalize();
    config
}

fn var(name: &str, value: &str) -> EnvVariable {
    EnvVariable {
        name: name.to_string(),
        value: value.to_string(),
        ..EnvVariable::default()
    }
}

fn substitution(variables: Vec<EnvVariable>) -> (tempfile::TempDir, Substitution) {
    let config = config_with(variables);
    let (temp, service) = temp_service(&config);
    let sub = service.prepare(EnvChannel::Repeater).unwrap();
    (temp, sub)
}

#[test]
fn skip_header_matches_case_insensitively() {
    assert!(skip_header("Host"));
    assert!(skip_header("content-length"));
    assert!(skip_header("Transfer-Encoding"));
    assert!(!skip_header("authorization"));
}

#[tokio::test]
async fn apply_url_replaces_path_and_query_with_encoding_and_keeps_authority() {
    let (_tmp, mut sub) = substitution(vec![var("tok", "a b/c?d")]);
    let mut url = "https://{{tok}}.example.com/api/{{tok}}/x?q={{tok}}#frag".to_string();
    assert!(sub.apply_url(&mut url).await);
    assert_eq!(
        url,
        "https://{{tok}}.example.com/api/a%20b%2Fc%3Fd/x?q=a%20b%2Fc%3Fd#frag"
    );

    let (_tmp, mut sub) = substitution(vec![var("tok", "a b/c?d")]);
    let mut url = "https://example.com/api/{{tok}}/x?q={{tok}}#frag".to_string();
    assert!(sub.apply_url(&mut url).await);
    assert_eq!(
        url,
        "https://example.com/api/a%20b%2Fc%3Fd/x?q=a%20b%2Fc%3Fd#frag"
    );
}

#[tokio::test]
async fn apply_url_without_markers_or_path_returns_false() {
    let (_tmp, mut sub) = substitution(vec![var("tok", "v")]);
    let mut url = "https://example.com/api".to_string();
    assert!(!sub.apply_url(&mut url).await);
    assert_eq!(url, "https://example.com/api");

    let mut bare = "https://example.com".to_string();
    assert!(!sub.apply_url(&mut bare).await);
    assert_eq!(bare, "https://example.com");

    let mut relative = "/api/{{tok}}?q={{tok}}".to_string();
    assert!(sub.apply_url(&mut relative).await);
    assert_eq!(relative, "/api/v?q=v");
}

#[tokio::test]
async fn unknown_or_disabled_markers_stay_literal() {
    let (_tmp, mut sub) = substitution(vec![
        var("token", "abc"),
        EnvVariable {
            enabled: false,
            ..var("off", "x")
        },
    ]);
    let mut value = "{{token}}-{{off}}-{{missing}}".to_string();
    assert!(sub.apply_header(&mut value).await);
    assert_eq!(value, "abc-{{off}}-{{missing}}");

    let mut only_unknown = "{{off}}-{{missing}}".to_string();
    assert!(!sub.apply_header(&mut only_unknown).await);
    assert_eq!(only_unknown, "{{off}}-{{missing}}");

    let mut unclosed = "{{token".to_string();
    assert!(!sub.apply_header(&mut unclosed).await);
    assert_eq!(unclosed, "{{token");
}

#[tokio::test]
async fn headers_skip_protected_names_and_share_request_cache() {
    let (_tmp, mut sub) = substitution(vec![EnvVariable {
        name: "id".to_string(),
        auto_update_type: crate::environment::model::EnvAutoUpdate::Uuid,
        ..EnvVariable::default()
    }]);
    let mut headers = HashMap::new();
    headers.insert("Host".to_string(), "{{id}}.example.com".to_string());
    headers.insert("Content-Length".to_string(), "{{id}}".to_string());
    headers.insert("Transfer-Encoding".to_string(), "{{id}}".to_string());
    headers.insert("Authorization".to_string(), "Bearer {{id}}".to_string());
    assert!(sub.apply_headers_map(&mut headers).await);
    assert_eq!(headers["Host"], "{{id}}.example.com");
    assert_eq!(headers["Content-Length"], "{{id}}");
    assert_eq!(headers["Transfer-Encoding"], "{{id}}");
    let id = headers["Authorization"]
        .strip_prefix("Bearer ")
        .unwrap()
        .to_string();
    assert_eq!(id.len(), 36);

    let mut btree = BTreeMap::new();
    btree.insert("X-Id".to_string(), "{{id}}".to_string());
    assert!(sub.apply_headers_btree(&mut btree).await);
    assert_eq!(btree["X-Id"], id);
}

#[tokio::test]
async fn apply_body_replaces_raw_text_and_skips_invalid_utf8_or_empty() {
    let (_tmp, mut sub) = substitution(vec![var("name", "dave")]);
    let mut body = br#"{"name":"{{name}}"}"#.to_vec();
    assert!(sub.apply_body(Some("application/json"), &mut body).await);
    assert_eq!(String::from_utf8(body).unwrap(), r#"{"name":"dave"}"#);

    let mut untouched = br#"{"name":"dave"}"#.to_vec();
    assert!(
        !sub.apply_body(Some("application/json"), &mut untouched)
            .await
    );

    let mut invalid = vec![0xff, 0xfe, b'{', b'{', b'n', b'a', b'm', b'e', b'}', b'}'];
    assert!(!sub.apply_body(None, &mut invalid).await);

    let mut empty = Vec::new();
    assert!(!sub.apply_body(Some("text/plain"), &mut empty).await);
}

#[tokio::test]
async fn form_body_encodes_touched_pairs_and_keeps_others() {
    let (_tmp, mut sub) = substitution(vec![var("tok", "x y&z")]);
    let mut body = b"a=1&b={{tok}}&c={{missing}}&flag".to_vec();
    assert!(
        sub.apply_body(
            Some("application/x-www-form-urlencoded; charset=utf-8"),
            &mut body,
        )
        .await
    );
    assert_eq!(
        String::from_utf8(body).unwrap(),
        "a=1&b=x+y%26z&c={{missing}}&flag"
    );
}

#[tokio::test]
async fn multipart_body_replaces_non_file_field_and_keeps_closing_boundary() {
    let (_tmp, mut sub) = substitution(vec![var("tok", "hi")]);
    let mut body = concat!(
        "--BOUND\r\n",
        "Content-Disposition: form-data; name=\"note\"\r\n\r\n",
        "hello {{tok}}\r\n",
        "--BOUND\r\n",
        "Content-Disposition: form-data; name=\"file\"; filename=\"a.txt\"\r\n\r\n",
        "{{tok}}\r\n",
        "--BOUND--\r\n"
    )
    .as_bytes()
    .to_vec();
    assert!(
        sub.apply_body(Some("multipart/form-data; boundary=\"BOUND\""), &mut body,)
            .await
    );
    let text = String::from_utf8(body).unwrap();
    assert!(text.contains("hello hi\r\n"));
    assert!(text.contains("filename=\"a.txt\"\r\n\r\n{{tok}}\r\n"));
    assert!(text.ends_with("--BOUND--\r\n"));
}
