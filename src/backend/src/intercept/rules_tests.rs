use super::*;

fn rule(
    match_type: MatchType,
    relationship: MatchRelationship,
    condition: &str,
) -> InterceptHttpRule {
    InterceptHttpRule {
        id: "rule".to_string(),
        enabled: true,
        operator: BooleanOperator::Or,
        match_type,
        relationship,
        condition: condition.to_string(),
    }
}

#[test]
fn defaults_match_burp_expectations() {
    let config = InterceptConfig::default();
    assert!(config.request.enabled);
    assert!(!config.response.enabled);
    assert!(config.websocket.intercept_client_to_server);
    assert!(config.websocket.intercept_server_to_client);
    assert!(!config.websocket.only_in_scope);
    assert!(config.editing.update_content_length_on_request);
    assert!(config.editing.update_content_length_on_response);
}

#[test]
fn validates_regex_and_relationship_combinations() {
    let mut config = InterceptConfig::default();
    config.request.rules = vec![rule(MatchType::Url, MatchRelationship::Matches, "(")];
    assert!(config.validate().unwrap_err().contains("正则无效"));

    config.request.rules = vec![rule(MatchType::Url, MatchRelationship::Matches, "")];
    assert!(config.validate().unwrap_err().contains("不能为空"));

    config.request.rules = vec![rule(MatchType::Url, MatchRelationship::WasModified, "")];
    assert!(config.validate().unwrap_err().contains("Request"));

    config.request.rules = vec![rule(
        MatchType::Request,
        MatchRelationship::WasIntercepted,
        "",
    )];
    assert!(config.validate().is_ok());

    config.request.rules = vec![rule(
        MatchType::StatusCode,
        MatchRelationship::Matches,
        "200",
    )];
    assert!(config.validate().unwrap_err().contains("状态码"));

    config.request.rules = vec![rule(MatchType::Request, MatchRelationship::Matches, "x")];
    assert!(config.validate().unwrap_err().contains("Request"));
}

#[test]
fn disabled_rules_skip_validation() {
    let mut config = InterceptConfig::default();
    let mut disabled = rule(MatchType::Url, MatchRelationship::Matches, "(");
    disabled.enabled = false;
    config.request.rules = vec![disabled];
    assert!(config.validate().is_ok());
    assert_eq!(
        config
            .request
            .rules
            .iter()
            .filter(|rule| rule.enabled)
            .count(),
        0
    );
}
