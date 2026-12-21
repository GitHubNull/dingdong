use std::collections::HashMap;

use crate::db::queries::FilterRecord;

use super::*;

fn simple_config(text: &str) -> MatchFilterConfig {
    MatchFilterConfig {
        enabled: true,
        mode: "simple".to_string(),
        simple: text.to_string(),
        yaml: String::new(),
    }
}

fn yaml_config(text: &str) -> MatchFilterConfig {
    MatchFilterConfig {
        enabled: true,
        mode: "yaml".to_string(),
        simple: String::new(),
        yaml: text.to_string(),
    }
}

fn matcher(config: &MatchFilterConfig) -> MatchMatcher {
    compile_match_matcher(config).unwrap().unwrap()
}

fn record() -> FilterRecord {
    FilterRecord {
        id: 1,
        method: "POST".to_string(),
        url: "https://api.example.com/v1/items?token=abc&page=2".to_string(),
        host: "api.example.com".to_string(),
        path: "/v1/items".to_string(),
        query: "token=abc&page=2".to_string(),
        request_headers: HashMap::from([
            ("Authorization".to_string(), "Bearer Secret".to_string()),
            ("X-Trace".to_string(), "trace-123".to_string()),
        ]),
        request_body: Some(
            br#"{"user":{"id":42,"name":"alice"},"items":[{"id":"a1"},{"id":"b2"}]}"#.to_vec(),
        ),
        request_content_type: "application/json".to_string(),
        port: 443,
        is_tls: true,
        ..FilterRecord::default()
    }
}

#[test]
fn simple_six_columns_and_wildcards() {
    let config = simple_config(
        "https, api.example.com, 443, path, keyword, /v1 # inline comment\n\
         *, *, *, query:token, keyword/i, ABC\n\
         , , , header:authorization, regex, ^Bearer\\s+Secret$ # trailing",
    );
    let compiled = matcher(&config);
    assert_eq!(compiled.rule_count(), 3);
    let value = record();
    assert!(compiled.matches(&value));
    let mut other = value.clone();
    other.is_tls = false;
    other.port = 80;
    other.host = "other.example.com".to_string();
    other.path = "/other".to_string();
    other.request_headers.remove("X-Trace");
    assert!(compiled.matches(&other));

    let another = FilterRecord {
        host: "other.example.com".to_string(),
        path: "/other".to_string(),
        query: "token=zzz".to_string(),
        request_headers: HashMap::from([(
            "authorization".to_string(),
            "Bearer Secret".to_string(),
        )]),
        ..FilterRecord::default()
    };
    assert!(compiled.matches(&another));
    let miss = FilterRecord {
        path: "/v2".to_string(),
        query: "page=1".to_string(),
        ..FilterRecord::default()
    };
    assert!(!compiled.matches(&miss));
}

#[test]
fn single_element_line_matches_path_keyword_only() {
    let compiled = matcher(&simple_config("# comment\n/admin"));
    assert!(compiled.matches(&FilterRecord {
        path: "/api/admin/users".to_string(),
        host: "x".to_string(),
        ..FilterRecord::default()
    }));
    assert!(!compiled.matches(&FilterRecord {
        path: "/api".to_string(),
        request_headers: HashMap::from([("x".to_string(), "/admin".to_string())]),
        ..FilterRecord::default()
    }));
    assert!(!compiled.needs_bodies());
}

#[test]
fn keyword_flags_and_first_mode_wins() {
    let full = matcher(&simple_config("*, *, *, path, keyword, /V1/ITEMS"));
    assert!(!full.matches(&record()));
    let insensitive = matcher(&simple_config("*, *, *, path, keyword/i, /V1/ITEMS"));
    assert!(insensitive.matches(&record()));
    let full_match = matcher(&simple_config("*, *, *, path, keyword/i/full, /V1/ITEMS"));
    assert!(full_match.matches(&record()));
    let full_miss = matcher(&simple_config("*, *, *, path, keyword/full, /v1"));
    assert!(!full_miss.matches(&record()));
    // First occurrence of keyword/regex wins; later mode tokens are ignored.
    let first_keyword = matcher(&simple_config(
        "*, *, *, path, keyword/regex/full, /v1/items",
    ));
    assert!(first_keyword.matches(&record()));
    let first_regex = matcher(&simple_config(
        "*, *, *, path, regex/keyword/i, ^/V1/ITEMS$",
    ));
    assert!(first_regex.matches(&record()));
}

#[test]
fn simple_errors_carry_line_numbers() {
    let config = simple_config("path\n# ok comment\n\nfoo,bar\n*, *, 70000, path, keyword, x\n*, *, *, path, keyword/unknown, x\n*, *, *, path, regex, [\n*, *, *, unknown, keyword, x\n");
    let validation = validate_match_config(&config);
    assert_eq!(validation.rule_count, 1);
    let lines: Vec<Option<u32>> = validation.errors.iter().map(|issue| issue.line).collect();
    assert_eq!(lines, vec![Some(4), Some(5), Some(6), Some(7), Some(8)]);
    let error = compile_match_matcher(&config).unwrap_err();
    assert_eq!(error.errors.len(), 5);
    assert!(error.to_string().contains("line 4"));
}

#[test]
fn deduplicates_normalized_rules_before_matching() {
    let config = simple_config(
        "https, API.EXAMPLE.COM, 443, path, keyword, /v1\n\
         https, api.example.com, 443, path, keyword, /v1\n\
         https, api.example.com, 443, path, keyword, /v2",
    );
    let validation = validate_match_config(&config);
    assert_eq!(validation.rule_count, 2);
    assert!(validation.errors.is_empty());
}

#[test]
fn yaml_rules_support_fields_comments_and_defaults() {
    let config = yaml_config(
        "rules:\n\
         \x20 - protocol: https # scheme\n\
         \x20   host: api.example.com\n\
         \x20   port: 443\n\
         \x20   location: json:user.name\n\
         \x20   type: keyword\n\
         \x20   value: ALICE\n\
         \x20   ignoreCase: true\n\
         \x20 - location: query:token\n\
         \x20   value: ^abc$\n\
         \x20   type: regex\n",
    );
    let validation = validate_match_config(&config);
    assert!(validation.errors.is_empty(), "{:?}", validation.errors);
    assert_eq!(validation.rule_count, 2);
    let compiled = matcher(&config);
    assert!(compiled.matches(&record()));
    assert!(compiled.needs_bodies());
    assert!(!matcher(&yaml_config("rules:\n  - location: path\n    value: /v1")).needs_bodies());
}

#[test]
fn yaml_errors_have_locations_and_unknown_fields_are_rejected() {
    let unknown = validate_match_config(&yaml_config("rules:\n  - value: x\n    extra: 1\n"));
    assert!(!unknown.errors.is_empty());
    let regex_flags = validate_match_config(&yaml_config(
        "rules:\n  - value: x\n    type: regex\n    ignoreCase: true\n",
    ));
    assert_eq!(regex_flags.errors[0].line, Some(2));
    assert!(regex_flags.errors[0].message.contains("rules[1]"));
    let bad_field = validate_match_config(&yaml_config(
        "rules:\n  - location: path\n    value: x\n    fullMatch: true\n    type: regex\n",
    ));
    assert!(bad_field.errors[0].message.contains("fullMatch"));
    let bad_port = validate_match_config(&yaml_config("rules:\n  - port: 0\n    value: x\n"));
    assert!(bad_port.errors[0].message.contains("out of range"));
    let empty = validate_match_config(&yaml_config("# only comments\n"));
    assert!(empty.errors[0].message.contains("no rules"));
}

#[test]
fn extracts_query_form_json_xml_header_and_any_locations() {
    let value = record();
    let cases = [
        ("query:token", "abc"),
        ("query", "page=2"),
        ("header:authorization", "Secret"),
        ("header:x-trace", "trace-123"),
        ("json:user.id", "42"),
        ("json:items.1.id", "b2"),
        ("json:items[0].id", "a1"),
        ("json", "alice"),
        ("body", "alice"),
        ("*", "trace-123"),
    ];
    for (location, needle) in cases {
        let compiled = matcher(&simple_config(&format!(
            "*, *, *, {location}, keyword, {needle}"
        )));
        assert!(
            compiled.matches(&value),
            "location {location} needle {needle}"
        );
    }
    let header_name = matcher(&simple_config(
        "*, *, *, header, keyword/full, Authorization",
    ));
    assert!(header_name.matches(&value));

    let xml_body =
        br#"<root><item><name>Alpha</name></item><item><name>Beta &amp; Co</name></item></root>"#;
    let xml_record = FilterRecord {
        request_body: Some(xml_body.to_vec()),
        request_content_type: "application/xml".to_string(),
        ..FilterRecord::default()
    };
    let xml_match = matcher(&simple_config(
        "*, *, *, xml:item.name, keyword/full, Beta & Co",
    ));
    assert!(xml_match.matches(&xml_record));
    let xml_miss = matcher(&simple_config("*, *, *, xml:item.name, keyword, Gamma"));
    assert!(!xml_miss.matches(&xml_record));
    assert!(matcher(&simple_config("*, *, *, xml, keyword, <root>")).matches(&xml_record));

    let form_record = FilterRecord {
        request_body: Some(b"username=alice&role=admin".to_vec()),
        request_content_type: "application/x-www-form-urlencoded".to_string(),
        ..FilterRecord::default()
    };
    assert!(matcher(&simple_config(
        "*, *, *, form:username, keyword/full, alice"
    ))
    .matches(&form_record));
    assert!(matcher(&simple_config("*, *, *, form, keyword, role=admin")).matches(&form_record));
}

#[test]
fn needs_bodies_only_for_body_locations() {
    assert!(!matcher(&simple_config("*, *, *, path, keyword, x")).needs_bodies());
    assert!(!matcher(&simple_config("*, *, *, query:token, keyword, x")).needs_bodies());
    assert!(!matcher(&simple_config("*, *, *, header, keyword, x")).needs_bodies());
    for location in [
        "json", "json:a.b", "xml", "xml:a.b", "form", "form:k", "body", "*",
    ] {
        assert!(
            matcher(&simple_config(&format!("*, *, *, {location}, keyword, x"))).needs_bodies(),
            "location {location}"
        );
    }
}

#[test]
fn validation_serializes_camel_case() {
    let validation = validate_match_config(&simple_config("only-path"));
    let value = serde_json::to_value(validation).unwrap();
    assert_eq!(value["ruleCount"], 1);
    assert_eq!(value["errors"].as_array().unwrap().len(), 0);
}
