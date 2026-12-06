//! 判定规则组与条件模型：对标 repeaterManger JudgmentRule/RuleCondition。

use serde::{Deserialize, Serialize};

/// 规则目标：规则作用于响应的哪个部分。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RuleTarget {
    /// 响应状态码
    StatusCode,
    /// 响应头
    ResponseHeader,
    /// 响应体
    ResponseBody,
    /// 响应时间（毫秒）
    ResponseTime,
    /// 与基准响应的相似度（0.0~1.0）
    Similarity,
}

impl RuleTarget {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::StatusCode => "statusCode",
            Self::ResponseHeader => "responseHeader",
            Self::ResponseBody => "responseBody",
            Self::ResponseTime => "responseTime",
            Self::Similarity => "similarity",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "responseHeader" => Self::ResponseHeader,
            "responseBody" => Self::ResponseBody,
            "responseTime" => Self::ResponseTime,
            "similarity" => Self::Similarity,
            _ => Self::StatusCode,
        }
    }

    /// repeaterManger YAML 导出名（大写下划线）。
    pub fn yaml_str(self) -> &'static str {
        match self {
            Self::StatusCode => "STATUS_CODE",
            Self::ResponseHeader => "RESPONSE_HEADER",
            Self::ResponseBody => "RESPONSE_BODY",
            Self::ResponseTime => "RESPONSE_TIME",
            Self::Similarity => "SIMILARITY",
        }
    }

    /// 解析参考 YAML 名（兼容 camelCase 内部名）。
    pub fn from_yaml(text: &str) -> Self {
        match text {
            "RESPONSE_HEADER" | "responseHeader" => Self::ResponseHeader,
            "RESPONSE_BODY" | "responseBody" => Self::ResponseBody,
            "RESPONSE_TIME" | "responseTime" => Self::ResponseTime,
            "SIMILARITY" | "similarity" => Self::Similarity,
            _ => Self::StatusCode,
        }
    }
}

/// 规则匹配方法。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RuleMethod {
    Regex,
    Contains,
    NotContains,
    Equals,
    NotEquals,
    GreaterThan,
    LessThan,
    NumericEquals,
    /// 与基准响应体的字节长度差
    LengthDiff,
}

impl RuleMethod {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Regex => "regex",
            Self::Contains => "contains",
            Self::NotContains => "notContains",
            Self::Equals => "equals",
            Self::NotEquals => "notEquals",
            Self::GreaterThan => "greaterThan",
            Self::LessThan => "lessThan",
            Self::NumericEquals => "numericEquals",
            Self::LengthDiff => "lengthDiff",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "contains" => Self::Contains,
            "notContains" => Self::NotContains,
            "equals" => Self::Equals,
            "notEquals" => Self::NotEquals,
            "greaterThan" => Self::GreaterThan,
            "lessThan" => Self::LessThan,
            "numericEquals" => Self::NumericEquals,
            "lengthDiff" => Self::LengthDiff,
            _ => Self::Regex,
        }
    }

    /// repeaterManger YAML 导出名（大写下划线）。
    pub fn yaml_str(self) -> &'static str {
        match self {
            Self::Regex => "REGEX",
            Self::Contains => "CONTAINS",
            Self::NotContains => "NOT_CONTAINS",
            Self::Equals => "EQUALS",
            Self::NotEquals => "NOT_EQUALS",
            Self::GreaterThan => "GREATER_THAN",
            Self::LessThan => "LESS_THAN",
            Self::NumericEquals => "NUMERIC_EQUALS",
            Self::LengthDiff => "LENGTH_DIFF",
        }
    }

    /// 解析参考 YAML 名（兼容 camelCase 内部名）。
    pub fn from_yaml(text: &str) -> Self {
        match text {
            "CONTAINS" | "contains" => Self::Contains,
            "NOT_CONTAINS" | "notContains" => Self::NotContains,
            "EQUALS" | "equals" => Self::Equals,
            "NOT_EQUALS" | "notEquals" => Self::NotEquals,
            "GREATER_THAN" | "greaterThan" => Self::GreaterThan,
            "LESS_THAN" | "lessThan" => Self::LessThan,
            "NUMERIC_EQUALS" | "numericEquals" => Self::NumericEquals,
            "LENGTH_DIFF" | "lengthDiff" => Self::LengthDiff,
            _ => Self::Regex,
        }
    }
}

/// 条件逻辑运算符。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConditionOperator {
    And,
    Or,
}

impl ConditionOperator {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::And => "and",
            Self::Or => "or",
        }
    }

    pub fn from_db(text: &str) -> Self {
        match text {
            "or" => Self::Or,
            _ => Self::And,
        }
    }

    /// YAML 名（AND/OR，兼容小写）。
    pub fn yaml_str(self) -> &'static str {
        match self {
            Self::And => "AND",
            Self::Or => "OR",
        }
    }

    pub fn from_yaml(text: &str) -> Self {
        match text.to_ascii_uppercase().as_str() {
            "OR" => Self::Or,
            _ => Self::And,
        }
    }
}

/// 规则条件：target × method × expression，可取反、可禁用、AND/OR 连接。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleCondition {
    #[serde(default)]
    pub id: i64,
    pub target: RuleTarget,
    pub method: RuleMethod,
    #[serde(default)]
    pub expression: String,
    #[serde(default)]
    pub negate: bool,
    #[serde(default = "default_operator")]
    pub operator: ConditionOperator,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub sort_order: i64,
}

fn default_operator() -> ConditionOperator {
    ConditionOperator::And
}

fn default_true() -> bool {
    true
}

impl Default for RuleCondition {
    fn default() -> Self {
        Self {
            id: 0,
            target: RuleTarget::StatusCode,
            method: RuleMethod::Regex,
            expression: String::new(),
            negate: false,
            operator: ConditionOperator::And,
            enabled: true,
            sort_order: 0,
        }
    }
}

impl RuleCondition {
    /// 有效：启用且表达式非空。
    pub fn is_valid(&self) -> bool {
        self.enabled && !self.expression.trim().is_empty()
    }

    /// 依赖 body 内容：空 Body 场景下无法正确评估。
    pub fn is_body_dependent(&self) -> bool {
        matches!(
            self.target,
            RuleTarget::ResponseBody | RuleTarget::Similarity
        ) || self.method == RuleMethod::LengthDiff
    }
}

/// 判定规则组：全局唯一 active 组参与判决。
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JudgmentRule {
    #[serde(default)]
    pub id: i64,
    #[serde(default)]
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub active: bool,
    /// true = 同步到用户级全局 YAML（跨工程复用，启动时合并回工程）
    #[serde(default)]
    pub persistent: bool,
    #[serde(default)]
    pub success_color: Option<String>,
    #[serde(default)]
    pub success_note: String,
    #[serde(default)]
    pub failure_color: Option<String>,
    #[serde(default)]
    pub failure_note: String,
    #[serde(default)]
    pub remark: String,
    #[serde(default)]
    pub conditions: Vec<RuleCondition>,
    #[serde(default)]
    pub created_at: String,
}

impl JudgmentRule {
    /// 有效：至少一条有效条件。
    pub fn is_valid(&self) -> bool {
        self.conditions.iter().any(RuleCondition::is_valid)
    }

    /// 有效条件列表（仅启用）。
    pub fn effective_conditions(&self) -> Vec<&RuleCondition> {
        self.conditions
            .iter()
            .filter(|condition| condition.enabled)
            .collect()
    }

    /// 是否包含依赖 body 的条件。
    pub fn has_body_dependent_condition(&self) -> bool {
        self.enabled
            && self.is_valid()
            && self
                .conditions
                .iter()
                .any(|condition| condition.is_valid() && condition.is_body_dependent())
    }

    /// 提取 SIMILARITY GREATER_THAN 条件的最小阈值（用于兜底判决）。
    pub fn min_similarity_threshold(&self) -> Option<f64> {
        let mut min: Option<f64> = None;
        for condition in &self.conditions {
            if !condition.is_valid()
                || condition.negate
                || condition.target != RuleTarget::Similarity
                || condition.method != RuleMethod::GreaterThan
            {
                continue;
            }
            if let Ok(value) = condition.expression.trim().parse::<f64>() {
                min = Some(min.map_or(value, |current| current.min(value)));
            }
        }
        min
    }
}
