//! 去重引擎单元测试。

use super::api_rule::ApiRule;
use super::dedup::*;

fn config(strategy: &str, expression: &str, priority: i64) -> DedupConfig {
    DedupConfig {
        strategy: strategy.to_string(),
        expression: expression.to_string(),
        priority,
        ..Default::default()
    }
}

fn input<'a>(url: &'a str, body: &'a [u8], content_type: Option<&'a str>) -> DedupInput<'a> {
    DedupInput {
        url,
        headers: "",
        body,
        content_type,
    }
}

#[test]
fn path_strategy_extracts_url_path() {
    let configs = [config("PATH", "", 10)];
    let (key, _) = compute_key(
        &configs,
        &input("https://a.com/api/users?id=1", b"", None),
        &[],
    );
    assert_eq!(key, "/api/users");
}

#[test]
fn chain_first_success_wins_and_fallback_to_path() {
    // JSON_BODY_FIELD 在无 JSON body 时失败 → 回退到 URL_PARAM → 再失败回退 PATH
    let configs = [
        config("JSON_BODY_FIELD", "user_id", 1),
        config("URL_PARAM", "id", 2),
    ];
    let (key, _) = compute_key(
        &configs,
        &input("https://a.com/x?id=42", b"plain", Some("text/plain")),
        &[],
    );
    assert_eq!(key, "42");
    let (key, _) = compute_key(&configs, &input("https://a.com/x", b"", None), &[]);
    assert_eq!(key, "/x");
}

#[test]
fn json_body_field_requires_json_content_type() {
    let configs = [config("JSON_BODY_FIELD", "user_id", 1)];
    let body = br#"{"user_id": 7}"#;
    let (key, _) = compute_key(
        &configs,
        &input("https://a.com/x", body, Some("application/json")),
        &[],
    );
    assert_eq!(key, "7");
    let (key, _) = compute_key(
        &configs,
        &input("https://a.com/x", body, Some("text/plain")),
        &[],
    );
    assert_eq!(key, "/x");
}

#[test]
fn form_field_and_url_param() {
    let configs = [config("FORM_FIELD", "order_id", 1)];
    let (key, _) = compute_key(
        &configs,
        &input(
            "https://a.com/x",
            b"order_id=A%20B&x=1",
            Some("application/x-www-form-urlencoded"),
        ),
        &[],
    );
    assert_eq!(key, "A B");
    let configs = [config("URL_PARAM", "page", 1)];
    let (key, _) = compute_key(&configs, &input("https://a.com/x?page=3", b"", None), &[]);
    assert_eq!(key, "3");
}

#[test]
fn api_strategy_uses_extraction_rules() {
    let rules = [ApiRule {
        source: "URL_PATH".to_string(),
        method: "REGEX".to_string(),
        expression: r"(/api/v\d+/users)/\d+".to_string(),
        priority: 1,
        ..Default::default()
    }];
    let configs = [config("API", "", 1)];
    let (key, _) = compute_key(
        &configs,
        &input("https://a.com/api/v2/users/99", b"", None),
        &rules,
    );
    assert_eq!(key, "/api/v2/users");
}

#[test]
fn keep_policy_picks() {
    let keys: Vec<String> = ["a", "b", "a", "c", "a"]
        .iter()
        .map(|s| s.to_string())
        .collect();
    assert_eq!(
        deduplicate_indices(&keys, DedupKeepPolicy::First),
        vec![0, 1, 3]
    );
    assert_eq!(
        deduplicate_indices(&keys, DedupKeepPolicy::Last),
        vec![4, 1, 3]
    );
    assert_eq!(
        deduplicate_indices(&keys, DedupKeepPolicy::Middle),
        vec![2, 1, 3]
    );
}

#[test]
fn validate_requires_expression_for_field_strategies() {
    assert!(config("JSON_BODY_FIELD", "", 10).validate().is_err());
    assert!(config("PATH", "", 10).validate().is_ok());
    assert!(config("PATH", "", 0).validate().is_err());
    assert!(config("PATH", "", 101).validate().is_err());
}
