use std::collections::HashMap;
use std::io::Write;

use flate2::write::GzEncoder;
use flate2::Compression;

use super::evaluate::{parse_status_ranges, NumericRange};
use super::*;
use crate::traffic::config::TrafficConfig;

fn service_in_temp() -> (tempfile::TempDir, TrafficService) {
    let temp = tempfile::tempdir().unwrap();
    let service = TrafficService::load(temp.path().join("traffic.json"));
    (temp, service)
}

fn facts<'a>(headers: &'a HashMap<String, String>, body: &'a [u8]) -> RequestFacts<'a> {
    RequestFacts {
        source: "proxy",
        method: "GET",
        host: "example.com",
        path: "/api/users",
        extension: None,
        has_params: false,
        has_body_params: false,
        content_type: None,
        headers,
        body,
    }
}

fn response<'a>(headers: &'a HashMap<String, String>, body: &'a [u8]) -> ResponseFacts<'a> {
    ResponseFacts {
        status_code: 200,
        content_type: None,
        headers,
        body,
    }
}

fn gzip(data: &[u8]) -> Vec<u8> {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(data).unwrap();
    encoder.finish().unwrap()
}

fn gzip_headers() -> HashMap<String, String> {
    HashMap::from([("content-encoding".to_string(), "gzip".to_string())])
}

#[test]
fn default_config_records_everything() {
    let (_temp, service) = service_in_temp();
    let headers = HashMap::new();
    let request = facts(&headers, b"");
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
}

#[test]
fn paused_recording_discards_requests() {
    let (_temp, service) = service_in_temp();
    service.set_recording(false).unwrap();
    let headers = HashMap::new();
    assert_eq!(
        service.evaluate_request(&facts(&headers, b"")),
        CaptureDecision::Discard
    );
}

#[test]
fn filters_source_method_host_and_path() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.source = "replay".to_string();
    config.filter.methods = vec!["POST".to_string()];
    config.filter.host_include = "example".to_string();
    config.filter.path_include = "^/api/".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
    request.source = "replay";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
    request.method = "POST";
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.host = "other.test";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
    request.host = "example.com";
    request.path = "/static/app.js";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
}

#[test]
fn filters_plugin_source_by_prefix_and_name() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.source = "plugin".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    request.source = "plugin:scanner";
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.source = "proxy";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);

    let mut config = service.config();
    config.filter.plugin_name = "Scanner".to_string();
    service.save_config(config).unwrap();
    request.source = "plugin:scanner";
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.source = "plugin:other";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
}

#[test]
fn normalizes_legacy_websocket_source() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("traffic.json");
    std::fs::write(
        &path,
        r#"{"version":1,"recording":true,"filter":{"source":"websocket"}}"#,
    )
    .unwrap();
    let service = TrafficService::load(path);
    assert_eq!(service.config().filter.source, "proxy");
    assert!(service.store.load_warning().is_none());
}

#[test]
fn host_exclude_wins_over_include() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.host_include = "example".to_string();
    config.filter.host_exclude = "cdn".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.host = "cdn.example.com";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
}

#[test]
fn path_exclude_wins_over_include() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.path_include = "^/api/".to_string();
    config.filter.path_exclude = "logout".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.path = "/api/logout?next=/";
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
}

#[test]
fn filters_extensions_and_param_requests() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.extensions = vec![".js".to_string(), "(none)".to_string()];
    config.filter.only_with_params = true;
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
    request.has_body_params = true;
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.extension = Some("JS");
    assert_eq!(
        service.evaluate_request(&request),
        CaptureDecision::IncludeNow
    );
    request.extension = Some("css");
    assert_eq!(service.evaluate_request(&request), CaptureDecision::Discard);
}

#[test]
fn request_body_search_decodes_content_encoding() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.request_body_contains = "SECRET".to_string();
    service.save_config(config).unwrap();

    let headers = gzip_headers();
    let body = gzip(b"token=secret-value");
    assert_eq!(
        service.evaluate_request(&facts(&headers, &body)),
        CaptureDecision::IncludeNow
    );
    let other = gzip(b"token=public");
    assert_eq!(
        service.evaluate_request(&facts(&headers, &other)),
        CaptureDecision::Discard
    );
}

#[test]
fn response_conditions_pend_until_response() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.status_expression = "200-299".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let decision = service.evaluate_request(&facts(&headers, b""));
    let CaptureDecision::Pending(snapshot) = decision else {
        panic!("expected pending decision");
    };
    assert_eq!(snapshot.source, "proxy");

    let mut matched = response(&headers, b"");
    assert!(TrafficService::evaluate_response(&snapshot, &matched));
    matched.status_code = 500;
    assert!(!TrafficService::evaluate_response(&snapshot, &matched));
}

#[test]
fn response_mime_falls_back_to_request_content_type() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.mime_include = "json".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let mut request = facts(&headers, b"");
    request.content_type = Some("application/json; charset=utf-8");
    let CaptureDecision::Pending(snapshot) = service.evaluate_request(&request) else {
        panic!("expected pending decision");
    };
    assert_eq!(
        snapshot.request_content_type.as_deref(),
        Some("application/json; charset=utf-8")
    );
    assert!(TrafficService::evaluate_response(
        &snapshot,
        &response(&headers, b"")
    ));

    let with_type = HashMap::new();
    let mut typed = response(&with_type, b"");
    typed.content_type = Some("text/html");
    assert!(!TrafficService::evaluate_response(&snapshot, &typed));
    typed.content_type = Some("application/problem+json");
    assert!(TrafficService::evaluate_response(&snapshot, &typed));
}

#[test]
fn response_body_search_decodes_content_encoding() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.response_body_contains = "find-me".to_string();
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let CaptureDecision::Pending(snapshot) = service.evaluate_request(&facts(&headers, b"")) else {
        panic!("expected pending decision");
    };
    let encoded_headers = gzip_headers();
    let body = gzip(b"payload FIND-ME inside");
    assert!(TrafficService::evaluate_response(
        &snapshot,
        &response(&encoded_headers, &body)
    ));
    let other = gzip(b"nothing here");
    assert!(!TrafficService::evaluate_response(
        &snapshot,
        &response(&encoded_headers, &other)
    ));
}

#[test]
fn only_with_response_pends_and_never_records_unanswered() {
    let (_temp, service) = service_in_temp();
    let mut config = TrafficConfig::default();
    config.filter.only_with_response = true;
    service.save_config(config).unwrap();

    let headers = HashMap::new();
    let decision = service.evaluate_request(&facts(&headers, b""));
    assert!(matches!(decision, CaptureDecision::Pending(_)));
}

#[test]
fn parses_status_expressions() {
    assert_eq!(parse_status_ranges("").unwrap(), Vec::new());
    assert_eq!(
        parse_status_ranges("200-299, 404").unwrap(),
        vec![
            NumericRange { min: 200, max: 299 },
            NumericRange { min: 404, max: 404 },
        ]
    );
    for invalid in ["99", "600", "300-200", "abc", "200-", "200,,404"] {
        assert!(
            parse_status_ranges(invalid).is_err(),
            "expected error for {invalid}"
        );
    }
}

#[test]
fn rejects_invalid_config() {
    let (_temp, service) = service_in_temp();

    let mut config = TrafficConfig::default();
    config.filter.source = "scanner".to_string();
    assert!(service.save_config(config).is_err());

    for source in ["proxy", "replay", "plugin"] {
        let mut config = TrafficConfig::default();
        config.filter.source = source.to_string();
        assert!(service.save_config(config).is_ok());
    }

    let mut config = TrafficConfig::default();
    config.filter.path_include = "(".to_string();
    assert!(service.save_config(config).is_err());

    let mut config = TrafficConfig::default();
    config.filter.status_expression = "200-".to_string();
    assert!(service.save_config(config).is_err());

    assert!(!service.config().filter.only_with_params);
}

#[test]
fn persists_and_reloads_config() {
    let (temp, service) = service_in_temp();
    let mut config = TrafficConfig {
        recording: false,
        ..TrafficConfig::default()
    };
    config.filter.methods = vec!["POST".to_string()];
    config.filter.host_include = "api.example".to_string();
    service.save_config(config.clone()).unwrap();

    let path = temp.path().join("traffic.json");
    assert!(path.exists());
    let reloaded = TrafficService::load(path);
    assert_eq!(reloaded.config(), config);

    reloaded.set_recording(true).unwrap();
    assert!(reloaded.config().recording);
    let reloaded_again = TrafficService::load(temp.path().join("traffic.json"));
    assert!(reloaded_again.config().recording);
}

#[test]
fn invalid_disk_config_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("traffic.json");
    std::fs::write(
        &path,
        r#"{"version":1,"recording":true,"filter":{"pathInclude":"("}}"#,
    )
    .unwrap();
    let service = TrafficService::load(path);
    assert!(service.config().recording);
    assert!(service.config().filter.path_include.is_empty());
    assert!(service.store.load_warning().is_some());
}
