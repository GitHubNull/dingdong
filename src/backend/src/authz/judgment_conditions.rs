//! 判定条件求值：AND/OR 混合逻辑与九种匹配方法。
//! 对标 repeaterManger JudgmentEngine.evaluateConditions/matchValue。

use regex::Regex;

use super::rule_model::{ConditionOperator, JudgmentRule, RuleCondition, RuleMethod, RuleTarget};

/// 条件求值上下文。
pub(crate) struct ConditionContext<'a> {
    pub status_code: i64,
    pub response_headers: &'a str,
    pub body_text: &'a str,
    pub similarity: f64,
    pub response_time_ms: i64,
    pub response_body: &'a [u8],
    pub baseline_body: Option<&'a [u8]>,
}

/// AND/OR 混合求值：所有 AND 条件必须满足，存在 OR 条件时至少一个 OR 满足。
/// 空表达式/禁用条件跳过；全部无效返回 false。
pub(crate) fn evaluate_conditions(conditions: &[&RuleCondition], ctx: &ConditionContext) -> bool {
    let mut has_any_valid = false;
    let mut and_result = true;
    let mut has_or = false;
    let mut or_result = false;

    for condition in conditions {
        if !condition.enabled || condition.expression.trim().is_empty() {
            continue;
        }
        has_any_valid = true;
        let target_value = extract_target_value(condition.target, ctx);
        let mut matched = match_value(condition, &target_value, ctx);
        if condition.negate {
            matched = !matched;
        }
        if condition.operator == ConditionOperator::Or {
            has_or = true;
            or_result = or_result || matched;
        } else if !matched {
            and_result = false;
        }
    }

    if !has_any_valid {
        return false;
    }
    and_result && (!has_or || or_result)
}

/// 提取条件 target 对应的值文本。
fn extract_target_value(target: RuleTarget, ctx: &ConditionContext) -> String {
    match target {
        RuleTarget::StatusCode => ctx.status_code.to_string(),
        RuleTarget::ResponseHeader => ctx.response_headers.to_string(),
        RuleTarget::ResponseBody => ctx.body_text.to_string(),
        RuleTarget::ResponseTime => ctx.response_time_ms.to_string(),
        RuleTarget::Similarity => ctx.similarity.to_string(),
    }
}

/// 九种匹配方法。
fn match_value(condition: &RuleCondition, target_value: &str, ctx: &ConditionContext) -> bool {
    let expression = condition.expression.trim();
    match condition.method {
        RuleMethod::Regex => Regex::new(expression)
            .map(|regex| regex.is_match(target_value))
            .unwrap_or(false),
        RuleMethod::Contains => target_value.contains(expression),
        RuleMethod::NotContains => !target_value.contains(expression),
        RuleMethod::Equals => target_value == expression,
        RuleMethod::NotEquals => target_value != expression,
        RuleMethod::GreaterThan => parse_pair(target_value, expression).is_some_and(|(a, b)| a > b),
        RuleMethod::LessThan => parse_pair(target_value, expression).is_some_and(|(a, b)| a < b),
        RuleMethod::NumericEquals => {
            parse_pair(target_value, expression).is_some_and(|(a, b)| a == b)
        }
        RuleMethod::LengthDiff => {
            let current = ctx.response_body.len() as i64;
            let baseline = ctx.baseline_body.map_or(0, |body| body.len() as i64);
            expression
                .parse::<f64>()
                .map(|limit| (current - baseline).abs() as f64 > limit)
                .unwrap_or(false)
        }
    }
}

/// 解析 (目标值, 表达式) 数值对。
fn parse_pair(value: &str, expression: &str) -> Option<(f64, f64)> {
    let a = value.trim().parse::<f64>().ok()?;
    let b = expression.trim().parse::<f64>().ok()?;
    Some((a, b))
}

/// 规则组是否包含依赖 body 的条件（委托模型方法）。
pub(crate) fn has_body_dependent_condition(rule: Option<&JudgmentRule>) -> bool {
    rule.is_some_and(JudgmentRule::has_body_dependent_condition)
}

/// 提取规则组 SIMILARITY GREATER_THAN 最小阈值（委托模型方法）。
pub(crate) fn min_similarity_threshold(rule: &JudgmentRule) -> Option<f64> {
    rule.min_similarity_threshold()
}
