use std::collections::HashMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::*;
use crate::mock::model::{MockMatchType, MockResponse, MockRule};
use crate::mock::store::MockStore;

fn rule(name: &str, response: MockResponse) -> MockRule {
    MockRule {
        id: String::new(),
        name: name.to_string(),
        enabled: true,
        priority: 0,
        method: String::new(),
        match_type: MockMatchType::Equals,
        pattern: "https://a.test/x".to_string(),
        response,
    }
}

fn service(temp: &tempfile::TempDir, response: MockResponse) -> MockService {
    let store = MockStore::new(temp.path().join("mock.yaml"), None, None);
    let service = MockService::new(Some(store), temp.path().join("cache"));
    service
        .save(MockConfig {
            rules: vec![rule("r1", response)],
            ..MockConfig::default()
        })
        .unwrap();
    service
}

fn request<'a>(
    method: &'a str,
    url: &'a str,
    headers: &'a HashMap<String, String>,
    body: &'a [u8],
) -> ScriptRequest<'a> {
    ScriptRequest {
        method,
        url,
        headers,
        body,
    }
}

#[tokio::test]
async fn static_response_matches_and_decodes_body() {
    let temp = tempfile::tempdir().unwrap();
    let mut headers = std::collections::BTreeMap::new();
    headers.insert("Content-Type".to_string(), "application/json".to_string());
    let service = service(
        &temp,
        MockResponse::Static {
            status: 201,
            headers,
            body_base64: STANDARD.encode(br#"{"ok":true}"#),
            delay_ms: 0,
        },
    );
    let request_headers = HashMap::new();
    let outcome = service
        .resolve(&request("GET", "https://a.test/x", &request_headers, b""))
        .await
        .unwrap();
    assert_eq!(outcome.rule_name, "r1");
    match outcome.action {
        MockAction::Respond(payload) => {
            assert_eq!(payload.status, 201);
            assert_eq!(payload.body, br#"{"ok":true}"#);
            assert_eq!(payload.headers["Content-Type"], "application/json");
        }
        _ => panic!("expected static response"),
    }
    assert!(service
        .resolve(&request(
            "GET",
            "https://a.test/other",
            &request_headers,
            b""
        ))
        .await
        .is_none());
}

#[tokio::test]
async fn global_disable_skips_rules() {
    let temp = tempfile::tempdir().unwrap();
    let service = service(&temp, MockResponse::default());
    let mut config = (*service.config()).clone();
    config.enabled = false;
    service.save(config).unwrap();
    let request_headers = HashMap::new();
    assert!(service
        .resolve(&request("GET", "https://a.test/x", &request_headers, b""))
        .await
        .is_none());
}

#[tokio::test]
async fn forward_response_returns_authority() {
    let temp = tempfile::tempdir().unwrap();
    let service = service(
        &temp,
        MockResponse::Forward {
            host: "127.0.0.1".to_string(),
            port: 18080,
            use_ssl: false,
        },
    );
    let request_headers = HashMap::new();
    let outcome = service
        .resolve(&request(
            "POST",
            "https://a.test/x",
            &request_headers,
            b"body",
        ))
        .await
        .unwrap();
    match outcome.action {
        MockAction::Forward { authority, use_ssl } => {
            assert_eq!(authority, "127.0.0.1:18080");
            assert!(!use_ssl);
        }
        _ => panic!("expected forward action"),
    }
}
