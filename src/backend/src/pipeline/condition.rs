//! 条件求值：switch/filter 共用的比较运算（数值可解析时数值比较，否则字典序）。

use serde_json::Value;

use super::values::EvalEnv;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConditionOp {
    Eq,
    Neq,
    Lt,
    Lte,
    Gt,
    Gte,
    Contains,
    NotContains,
    Regex,
    StartsWith,
    EndsWith,
    Empty,
    NotEmpty,
    Between,
    Always,
}

impl ConditionOp {
    fn parse(raw: &str) -> Result<Self, String> {
        match raw {
            "eq" => Ok(Self::Eq),
            "neq" => Ok(Self::Neq),
            "lt" => Ok(Self::Lt),
            "lte" => Ok(Self::Lte),
            "gt" => Ok(Self::Gt),
            "gte" => Ok(Self::Gte),
            "contains" => Ok(Self::Contains),
            "notContains" => Ok(Self::NotContains),
            "regex" => Ok(Self::Regex),
            "startsWith" => Ok(Self::StartsWith),
            "endsWith" => Ok(Self::EndsWith),
            "empty" => Ok(Self::Empty),
            "notEmpty" => Ok(Self::NotEmpty),
            "between" => Ok(Self::Between),
            "always" => Ok(Self::Always),
            other => Err(format!("未知条件运算: {other}")),
        }
    }
}

#[derive(Debug, Clone)]
pub struct Condition {
    pub op: ConditionOp,
    pub value: String,
    pub value2: String,
}

impl Condition {
    /// 从规则对象解析：`{"op": "eq", "value": "...", "value2": "..."}`。
    pub fn from_value(rule: &Value) -> Result<Self, String> {
        let object = rule
            .as_object()
            .ok_or_else(|| "条件规则必须是对象".to_string())?;
        let op = object
            .get("op")
            .and_then(Value::as_str)
            .ok_or_else(|| "条件规则缺少 op".to_string())?;
        Ok(Self {
            op: ConditionOp::parse(op)?,
            value: object
                .get("value")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
            value2: object
                .get("value2")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
        })
    }

    /// 对输入值求条件（value/value2 先经模板展开）。
    pub fn eval(&self, env: &EvalEnv, input: &str) -> Result<bool, String> {
        let value = env.expand(&self.value);
        let value2 = env.expand(&self.value2);
        match self.op {
            ConditionOp::Eq => Ok(input == value),
            ConditionOp::Neq => Ok(input != value),
            ConditionOp::Lt => Ok(compare(input, &value, |ord| {
                ord == std::cmp::Ordering::Less
            })),
            ConditionOp::Lte => Ok(compare(input, &value, |ord| {
                ord != std::cmp::Ordering::Greater
            })),
            ConditionOp::Gt => Ok(compare(input, &value, |ord| {
                ord == std::cmp::Ordering::Greater
            })),
            ConditionOp::Gte => Ok(compare(input, &value, |ord| {
                ord != std::cmp::Ordering::Less
            })),
            ConditionOp::Contains => Ok(input.contains(&value)),
            ConditionOp::NotContains => Ok(!input.contains(&value)),
            ConditionOp::Regex => {
                let regex =
                    regex::Regex::new(&value).map_err(|error| format!("正则无效: {error}"))?;
                Ok(regex.is_match(input))
            }
            ConditionOp::StartsWith => Ok(input.starts_with(&value)),
            ConditionOp::EndsWith => Ok(input.ends_with(&value)),
            ConditionOp::Empty => Ok(input.is_empty()),
            ConditionOp::NotEmpty => Ok(!input.is_empty()),
            ConditionOp::Between => {
                Ok(
                    compare(input, &value, |ord| ord != std::cmp::Ordering::Less)
                        && compare(input, &value2, |ord| ord != std::cmp::Ordering::Greater),
                )
            }
            ConditionOp::Always => Ok(true),
        }
    }
}

/// 数值可解析（且有限）时数值比较，否则字典序。
fn compare(left: &str, right: &str, predicate: impl Fn(std::cmp::Ordering) -> bool) -> bool {
    let numeric = left.trim().parse::<f64>().ok().filter(|v| v.is_finite());
    let numeric_r = right.trim().parse::<f64>().ok().filter(|v| v.is_finite());
    match (numeric, numeric_r) {
        (Some(left), Some(right)) => left.partial_cmp(&right).map(predicate).unwrap_or(false),
        _ => predicate(left.cmp(right)),
    }
}

#[cfg(test)]
#[path = "condition_tests.rs"]
mod tests;
