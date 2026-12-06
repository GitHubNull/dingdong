//! 条件求值测试：AND/OR 混合、negate、空表达式、无效正则。

use super::judgment_conditions::{evaluate_conditions, ConditionContext};
use super::rule_model::{ConditionOperator, RuleCondition, RuleMethod, RuleTarget};

fn ctx(status: i64, body: &[u8]) -> ConditionContext<'_> {
    ConditionContext {
        status_code: status,
        response_headers: "X-Test: yes",
        body_text: std::str::from_utf8(body).unwrap_or(""),
        similarity: 0.85,
        response_time_ms: 42,
        response_body: body,
        baseline_body: Some(b"baseline"),
    }
}

fn condition(
    target: RuleTarget,
    method: RuleMethod,
    expression: &str,
    operator: ConditionOperator,
) -> RuleCondition {
    RuleCondition {
        target,
        method,
        expression: expression.to_string(),
        operator,
        ..Default::default()
    }
}

#[test]
fn and_all_match() {
    let conditions = [
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "200",
            ConditionOperator::And,
        ),
        condition(
            RuleTarget::ResponseBody,
            RuleMethod::Contains,
            "data",
            ConditionOperator::And,
        ),
    ];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(evaluate_conditions(&refs, &ctx(200, br#"{"data":1}"#)));
}

#[test]
fn and_one_miss_fails() {
    let conditions = [
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "200",
            ConditionOperator::And,
        ),
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "500",
            ConditionOperator::And,
        ),
    ];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn or_any_match_succeeds() {
    let conditions = [
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "200",
            ConditionOperator::And,
        ),
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "500",
            ConditionOperator::Or,
        ),
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "200",
            ConditionOperator::Or,
        ),
    ];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn or_all_miss_fails() {
    let conditions = [
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "200",
            ConditionOperator::And,
        ),
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "500",
            ConditionOperator::Or,
        ),
        condition(
            RuleTarget::StatusCode,
            RuleMethod::Equals,
            "404",
            ConditionOperator::Or,
        ),
    ];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn negate_inverts_result() {
    let mut negate_condition = condition(
        RuleTarget::StatusCode,
        RuleMethod::Equals,
        "200",
        ConditionOperator::And,
    );
    negate_condition.negate = true;
    let refs = vec![&negate_condition];
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
    assert!(evaluate_conditions(&refs, &ctx(403, b"ok")));
}

#[test]
fn empty_expression_skipped_all_invalid_returns_false() {
    let conditions = [condition(
        RuleTarget::StatusCode,
        RuleMethod::Equals,
        "  ",
        ConditionOperator::And,
    )];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn disabled_condition_skipped() {
    let mut disabled = condition(
        RuleTarget::StatusCode,
        RuleMethod::Equals,
        "200",
        ConditionOperator::And,
    );
    disabled.enabled = false;
    let refs = vec![&disabled];
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn invalid_regex_returns_false() {
    let conditions = [condition(
        RuleTarget::ResponseBody,
        RuleMethod::Regex,
        "([invalid",
        ConditionOperator::And,
    )];
    let refs: Vec<&RuleCondition> = conditions.iter().collect();
    assert!(!evaluate_conditions(&refs, &ctx(200, b"ok")));
}

#[test]
fn numeric_methods() {
    let gt = condition(
        RuleTarget::Similarity,
        RuleMethod::GreaterThan,
        "0.8",
        ConditionOperator::And,
    );
    assert!(evaluate_conditions(&[&gt], &ctx(200, b"ok")));
    let lt = condition(
        RuleTarget::ResponseTime,
        RuleMethod::LessThan,
        "100",
        ConditionOperator::And,
    );
    assert!(evaluate_conditions(&[&lt], &ctx(200, b"ok")));
    let eq = condition(
        RuleTarget::ResponseTime,
        RuleMethod::NumericEquals,
        "42",
        ConditionOperator::And,
    );
    assert!(evaluate_conditions(&[&eq], &ctx(200, b"ok")));
}

#[test]
fn length_diff_method() {
    // |3 - 8| = 5 > 3
    let diff = condition(
        RuleTarget::StatusCode,
        RuleMethod::LengthDiff,
        "3",
        ConditionOperator::And,
    );
    assert!(evaluate_conditions(&[&diff], &ctx(200, b"abc")));
    // |3 - 8| = 5 > 10 不成立
    let no_diff = condition(
        RuleTarget::StatusCode,
        RuleMethod::LengthDiff,
        "10",
        ConditionOperator::And,
    );
    assert!(!evaluate_conditions(&[&no_diff], &ctx(200, b"abc")));
}

#[test]
fn header_target_matches() {
    let contains = condition(
        RuleTarget::ResponseHeader,
        RuleMethod::Contains,
        "X-Test",
        ConditionOperator::And,
    );
    assert!(evaluate_conditions(&[&contains], &ctx(200, b"ok")));
}
