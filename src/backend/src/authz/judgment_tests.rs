//! 三层判决引擎测试：覆盖 Java 版 JudgmentEngine 全部关键分支。

use super::judgment::{judge, JudgeInput};
use super::model::JudgmentResult;
use super::rule_model::{ConditionOperator, JudgmentRule, RuleCondition, RuleMethod, RuleTarget};

fn input<'a>(
    status: i64,
    body: &'a [u8],
    baseline_body: Option<&'a [u8]>,
    baseline_status: i64,
) -> JudgeInput<'a> {
    JudgeInput {
        status_code: status,
        response_headers: "Content-Type: application/json",
        response_body: body,
        baseline_body,
        baseline_status,
        baseline_content_type: Some("application/json"),
        threshold: 0.7,
        response_time_ms: 100,
        all_fields_empty: false,
        active_rule: None,
        default_rule: None,
    }
}

#[test]
fn invalid_baseline_returns_error() {
    let outcome = judge(&input(200, b"{}", None, 0));
    assert_eq!(outcome.result, JudgmentResult::Error);
}

#[test]
fn identical_bodies_escalated_by_default_threshold() {
    let outcome = judge(&input(
        200,
        br#"{"data":[1,2,3]}"#,
        Some(br#"{"data":[1,2,3]}"#),
        200,
    ));
    assert_eq!(outcome.result, JudgmentResult::Escalated);
    assert!(outcome.similarity >= 0.7);
}

#[test]
fn different_bodies_below_threshold_not_escalated() {
    let outcome = judge(&input(
        200,
        br#"{"error":"denied"}"#,
        Some(br#"{"data":[1,2,3],"users":["a","b"]}"#),
        200,
    ));
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn anonymous_auth_failure_is_safe() {
    let mut judge_input = input(
        403,
        br#"{"error":"forbidden"}"#,
        Some(br#"{"data":[1,2,3]}"#),
        200,
    );
    judge_input.all_fields_empty = true;
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn non_anonymous_auth_failure_is_pending() {
    let outcome = judge(&input(
        401,
        br#"{"error":"unauthorized"}"#,
        Some(br#"{"data":[1,2,3]}"#),
        200,
    ));
    assert_eq!(outcome.result, JudgmentResult::Pending);
}

#[test]
fn empty_body_both_same_status_safe() {
    let outcome = judge(&input(204, b"", Some(b""), 204));
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn empty_baseline_nonempty_test_2xx_escalated() {
    let outcome = judge(&input(200, br#"{"data":1}"#, Some(b""), 204));
    assert_eq!(outcome.result, JudgmentResult::Escalated);
}

#[test]
fn empty_baseline_nonempty_test_4xx_safe() {
    let outcome = judge(&input(403, br#"{"error":"x"}"#, Some(b""), 204));
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn empty_test_nonempty_baseline_4xx_safe() {
    let outcome = judge(&input(404, b"", Some(br#"{"data":[1,2,3]}"#), 200));
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn empty_test_nonempty_baseline_2xx_safe() {
    let outcome = judge(&input(204, b"", Some(br#"{"data":[1,2,3]}"#), 200));
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

fn status_rule(expression: &str) -> JudgmentRule {
    JudgmentRule {
        id: 1,
        name: "状态码规则".to_string(),
        enabled: true,
        active: true,
        success_note: String::new(),
        conditions: vec![RuleCondition {
            target: RuleTarget::StatusCode,
            method: RuleMethod::Equals,
            expression: expression.to_string(),
            ..Default::default()
        }],
        ..Default::default()
    }
}

#[test]
fn active_rule_hit_escalated() {
    let rule = status_rule("200");
    let mut judge_input = input(200, br#"{"a":1}"#, Some(br#"{"b":2}"#), 200);
    judge_input.active_rule = Some(&rule);
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::Escalated);
    assert_eq!(outcome.rule_name.as_deref(), Some("状态码规则"));
}

#[test]
fn active_rule_miss_falls_to_default_judgment() {
    let rule = status_rule("500");
    let mut judge_input = input(
        200,
        br#"{"error":"denied"}"#,
        Some(br#"{"data":[1,2,3],"users":["a"]}"#),
        200,
    );
    judge_input.active_rule = Some(&rule);
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn active_rule_similarity_threshold_used_as_fallback() {
    let rule = JudgmentRule {
        id: 1,
        name: "相似度规则".to_string(),
        enabled: true,
        active: true,
        conditions: vec![RuleCondition {
            target: RuleTarget::Similarity,
            method: RuleMethod::GreaterThan,
            expression: "0.95".to_string(),
            ..Default::default()
        }],
        ..Default::default()
    };
    // 相似度 0.7~0.95 之间：活跃规则未命中且因低相似度拒绝 → 用 0.95 兜底 → 不越权
    let mut judge_input = input(
        200,
        br#"{"data":[1,2,3],"extra":true}"#,
        Some(br#"{"data":[1,2,3]}"#),
        200,
    );
    judge_input.active_rule = Some(&rule);
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}

#[test]
fn default_rule_safety_net_escalated() {
    let active = status_rule("500");
    let default_rule = JudgmentRule {
        id: 0,
        name: "默认相似度".to_string(),
        enabled: true,
        active: false,
        conditions: vec![RuleCondition {
            target: RuleTarget::Similarity,
            method: RuleMethod::GreaterThan,
            expression: "0.9".to_string(),
            operator: ConditionOperator::And,
            ..Default::default()
        }],
        ..Default::default()
    };
    // 相似度 0.958 > 0.9：默认规则命中
    let mut judge_input = input(
        200,
        br#"{"data":[1,2,3,4,5,6,7,8,9,10]}"#,
        Some(br#"{"data":[1,2,3,4,5,6,7,8,9,10],"x":1}"#),
        200,
    );
    judge_input.active_rule = Some(&active);
    judge_input.default_rule = Some(&default_rule);
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::Escalated);
    assert_eq!(outcome.rule_name.as_deref(), Some("默认相似度"));
}

#[test]
fn empty_body_with_body_dependent_rule_goes_to_rules() {
    let rule = JudgmentRule {
        id: 1,
        name: "body规则".to_string(),
        enabled: true,
        active: true,
        conditions: vec![
            RuleCondition {
                target: RuleTarget::StatusCode,
                method: RuleMethod::Equals,
                expression: "204".to_string(),
                ..Default::default()
            },
            // body 依赖条件：触发规则判决而非空 Body 专项
            RuleCondition {
                target: RuleTarget::ResponseBody,
                method: RuleMethod::NotContains,
                expression: "x".to_string(),
                ..Default::default()
            },
        ],
        ..Default::default()
    };
    // 含 body 依赖条件时跳过空 Body 专项，走规则判决（空 body 不含 "x" → 命中）
    let mut judge_input = input(204, b"", Some(br#"{"x":1}"#), 200);
    judge_input.active_rule = Some(&rule);
    let outcome = judge(&judge_input);
    assert_eq!(outcome.result, JudgmentResult::Escalated);
}

#[test]
fn binary_length_ratio_above_threshold_escalated() {
    // 二进制按长度比：90/100=0.9 ≥ 阈值 0.7 → 越权
    let body_a = vec![0u8; 100];
    let body_b = vec![1u8; 90];
    let outcome = judge(&JudgeInput {
        status_code: 200,
        response_headers: "Content-Type: application/octet-stream",
        response_body: &body_a,
        baseline_body: Some(&body_b),
        baseline_status: 200,
        baseline_content_type: Some("application/octet-stream"),
        threshold: 0.7,
        response_time_ms: 10,
        all_fields_empty: false,
        active_rule: None,
        default_rule: None,
    });
    assert_eq!(outcome.result, JudgmentResult::Escalated);
}

#[test]
fn binary_length_ratio_below_threshold_not_escalated() {
    let body_a = vec![0u8; 100];
    let body_b = vec![1u8; 10];
    let outcome = judge(&JudgeInput {
        status_code: 200,
        response_headers: "Content-Type: application/octet-stream",
        response_body: &body_a,
        baseline_body: Some(&body_b),
        baseline_status: 200,
        baseline_content_type: Some("application/octet-stream"),
        threshold: 0.7,
        response_time_ms: 10,
        all_fields_empty: false,
        active_rule: None,
        default_rule: None,
    });
    assert_eq!(outcome.result, JudgmentResult::NotEscalated);
}
