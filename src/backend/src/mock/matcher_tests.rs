use super::*;
use crate::mock::model::{MockConfig, MockMatchType, MockResponse, MockRule};

fn rule(name: &str, priority: i32, match_type: MockMatchType, pattern: &str) -> MockRule {
    MockRule {
        id: name.to_string(),
        name: name.to_string(),
        enabled: true,
        priority,
        method: String::new(),
        match_type,
        pattern: pattern.to_string(),
        response: MockResponse::default(),
    }
}

fn compiled(rules: Vec<MockRule>) -> Vec<CompiledRule> {
    compile_rules(&MockConfig {
        rules,
        ..MockConfig::default()
    })
    .unwrap()
}

#[test]
fn supports_all_five_match_types() {
    let rules = compiled(vec![
        rule("equals", 0, MockMatchType::Equals, "https://a.test/x"),
        rule("contains", 0, MockMatchType::Contains, "a.test"),
        rule("starts", 0, MockMatchType::StartsWith, "https://b.test"),
        rule("ends", 0, MockMatchType::EndsWith, ".json"),
        rule("regex", 0, MockMatchType::Regex, r"https://c\.test/\d+"),
    ]);
    let hit = |url: &str| {
        find_match(&rules, "GET", url)
            .map(|rule| rule.rule.name.as_str())
            .unwrap_or_default()
    };
    assert_eq!(hit("https://a.test/x"), "equals");
    assert_eq!(hit("https://a.test/x/y"), "contains");
    assert_eq!(hit("https://b.test/any"), "starts");
    assert_eq!(hit("https://c.test/data.json"), "ends");
    assert_eq!(hit("https://c.test/123"), "regex");
    assert_eq!(hit("https://c.test/123/4"), "");
}

#[test]
fn regex_is_full_match() {
    let rules = compiled(vec![rule("re", 0, MockMatchType::Regex, "/a")]);
    assert!(find_match(&rules, "GET", "/a").is_some());
    assert!(find_match(&rules, "GET", "xax").is_none());
}

#[test]
fn method_is_optional_and_case_insensitive() {
    let mut any = rule("any", 0, MockMatchType::Equals, "/x");
    any.method.clear();
    let mut post = rule("post", 1, MockMatchType::Equals, "/x");
    post.method = "post".to_string();
    let rules = compiled(vec![any, post]);
    assert_eq!(find_match(&rules, "DELETE", "/x").unwrap().rule.name, "any");
    let only_post = compiled(vec![rule("p", 0, MockMatchType::Equals, "/x")]);
    assert!(find_match(&only_post, "GET", "/x").is_some());
    let mut post_only = only_post;
    post_only[0].rule.method = "POST".to_string();
    assert!(find_match(&post_only, "post", "/x").is_some());
    assert!(find_match(&post_only, "GET", "/x").is_none());
}

#[test]
fn priority_sorts_ascending_and_disabled_rows_are_skipped() {
    let mut low = rule("low", 20, MockMatchType::Contains, "a.test");
    let high = rule("high", 10, MockMatchType::Contains, "a.test");
    let mut disabled = rule("disabled", 1, MockMatchType::Contains, "a.test");
    disabled.enabled = false;
    low.enabled = true;
    let rules = compiled(vec![low, high, disabled]);
    assert_eq!(
        find_match(&rules, "GET", "https://a.test/")
            .unwrap()
            .rule
            .name,
        "high"
    );
}
