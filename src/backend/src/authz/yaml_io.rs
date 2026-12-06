//! YAML 导入导出：判决规则组 / 去重配置 / API 提取规则 / Scope 条目。
//! 前三种格式与 repeaterManger 的 YAML key 保持一致，可与 Burp 插件侧互导。

use serde::{Deserialize, Serialize};

use super::api_rule::ApiRule;
use super::dedup::DedupConfig;
use super::rule_model::{ConditionOperator, JudgmentRule, RuleCondition, RuleMethod, RuleTarget};
use super::scope::AuthzScopeEntry;

// ---------- 判决规则组（version "2"，顶层 judgment_rule_groups） ----------

#[derive(Serialize)]
struct RulesFile {
    version: String,
    judgment_rule_groups: Vec<RuleGroupYaml>,
}

#[derive(Serialize, Deserialize)]
struct RuleGroupYaml {
    name: String,
    #[serde(default)]
    is_active: bool,
    #[serde(default = "yaml_true")]
    enabled: bool,
    #[serde(default)]
    success_color: Option<String>,
    #[serde(default)]
    failure_color: Option<String>,
    #[serde(default)]
    success_note: String,
    #[serde(default)]
    failure_note: String,
    #[serde(default)]
    remark: String,
    #[serde(default)]
    global: bool,
    #[serde(default)]
    conditions: Vec<RuleConditionYaml>,
}

#[derive(Serialize, Deserialize, PartialEq)]
struct RuleConditionYaml {
    target: String,
    method: String,
    #[serde(default)]
    expression: String,
    #[serde(default)]
    negate: bool,
    #[serde(default = "yaml_and")]
    operator: String,
}

fn yaml_true() -> bool {
    true
}

fn yaml_and() -> String {
    "AND".to_string()
}

/// 导出规则组（给定集合）为参考格式 YAML。
pub fn export_rules(rules: &[JudgmentRule]) -> Result<String, String> {
    let file = RulesFile {
        version: "2".to_string(),
        judgment_rule_groups: rules
            .iter()
            .map(|rule| RuleGroupYaml {
                name: rule.name.clone(),
                is_active: rule.active,
                enabled: rule.enabled,
                success_color: rule.success_color.clone(),
                failure_color: rule.failure_color.clone(),
                success_note: rule.success_note.clone(),
                failure_note: rule.failure_note.clone(),
                remark: rule.remark.clone(),
                global: rule.persistent,
                conditions: rule
                    .conditions
                    .iter()
                    .map(|condition| RuleConditionYaml {
                        target: condition.target.yaml_str().to_string(),
                        method: condition.method.yaml_str().to_string(),
                        expression: condition.expression.clone(),
                        negate: condition.negate,
                        operator: condition.operator.yaml_str().to_string(),
                    })
                    .collect(),
            })
            .collect(),
    };
    serde_yaml::to_string(&file).map_err(|error| format!("规则组导出失败: {error}"))
}

/// 解析规则组 YAML；无条件的组丢弃（对标参考）。
pub fn parse_rules(yaml: &str) -> Result<Vec<JudgmentRule>, String> {
    #[derive(Deserialize)]
    struct RawFile {
        #[serde(default)]
        judgment_rule_groups: Vec<RuleGroupYaml>,
    }
    let raw: RawFile =
        serde_yaml::from_str(yaml).map_err(|error| format!("规则组 YAML 解析失败: {error}"))?;
    Ok(raw
        .judgment_rule_groups
        .into_iter()
        .filter(|group| !group.conditions.is_empty())
        .map(|group| JudgmentRule {
            id: 0,
            name: group.name,
            enabled: group.enabled,
            active: group.is_active,
            persistent: group.global,
            success_color: group.success_color,
            success_note: group.success_note,
            failure_color: group.failure_color,
            failure_note: group.failure_note,
            remark: group.remark,
            conditions: group
                .conditions
                .into_iter()
                .enumerate()
                .map(|(index, condition)| RuleCondition {
                    id: 0,
                    target: RuleTarget::from_yaml(&condition.target),
                    method: RuleMethod::from_yaml(&condition.method),
                    expression: condition.expression,
                    negate: condition.negate,
                    operator: ConditionOperator::from_yaml(&condition.operator),
                    enabled: true,
                    sort_order: index as i64,
                })
                .collect(),
            created_at: String::new(),
        })
        .collect())
}

/// 规则组合并去重键：全部条件逐项相等（target/method/expression/negate/operator）。
pub fn rule_conditions_key(rule: &JudgmentRule) -> String {
    rule.conditions
        .iter()
        .map(|condition| {
            format!(
                "{}|{}|{}|{}|{}",
                condition.target.yaml_str(),
                condition.method.yaml_str(),
                condition.expression,
                condition.negate,
                condition.operator.yaml_str()
            )
        })
        .collect::<Vec<_>>()
        .join("&&")
}

// ---------- Scope 条目（version "1"，顶层 entries） ----------

#[derive(Serialize)]
struct ScopeFile {
    version: String,
    entries: Vec<ScopeEntryYaml>,
}

#[derive(Serialize, Deserialize)]
struct ScopeEntryYaml {
    #[serde(default)]
    name: String,
    #[serde(default, rename = "urlPattern")]
    url_pattern: String,
    #[serde(default = "yaml_true")]
    enabled: bool,
    #[serde(default)]
    description: String,
}

/// 导出 Scope 条目为 YAML。
pub fn export_scope(entries: &[AuthzScopeEntry]) -> Result<String, String> {
    let file = ScopeFile {
        version: "1".to_string(),
        entries: entries
            .iter()
            .map(|entry| ScopeEntryYaml {
                name: entry.name.clone(),
                url_pattern: entry.url_pattern.clone(),
                enabled: entry.enabled,
                description: entry.description.clone(),
            })
            .collect(),
    };
    serde_yaml::to_string(&file).map_err(|error| format!("Scope 条目导出失败: {error}"))
}

/// 解析 Scope 条目 YAML；URL 模式为空的条目跳过。
pub fn parse_scope(yaml: &str) -> Result<Vec<AuthzScopeEntry>, String> {
    #[derive(Deserialize)]
    struct RawFile {
        #[serde(default)]
        entries: Vec<ScopeEntryYaml>,
    }
    let raw: RawFile =
        serde_yaml::from_str(yaml).map_err(|error| format!("Scope 条目 YAML 解析失败: {error}"))?;
    Ok(raw
        .entries
        .into_iter()
        .filter(|entry| !entry.url_pattern.trim().is_empty())
        .map(|entry| AuthzScopeEntry {
            id: 0,
            name: entry.name,
            url_pattern: entry.url_pattern,
            enabled: entry.enabled,
            description: entry.description,
            created_at: String::new(),
        })
        .collect())
}

// ---------- 去重配置（version "1"，顶层 configs） ----------
#[derive(Serialize)]
struct DedupFile {
    version: String,
    configs: Vec<DedupYaml>,
}

#[derive(Serialize, Deserialize)]
struct DedupYaml {
    #[serde(default)]
    strategy: String,
    #[serde(default)]
    expression: String,
    #[serde(default, rename = "keepPolicy")]
    keep_policy: String,
    #[serde(default = "yaml_ten")]
    priority: i64,
    #[serde(default = "yaml_true")]
    enabled: bool,
    /// GLOBAL/SESSION（参考取值）；导入时 SESSION 映射为 project
    #[serde(default = "yaml_global", rename = "storageType")]
    storage_type: String,
}

fn yaml_ten() -> i64 {
    10
}

fn yaml_global() -> String {
    "GLOBAL".to_string()
}

/// 导出去重配置为参考格式 YAML。
pub fn export_dedup(configs: &[DedupConfig]) -> Result<String, String> {
    let file = DedupFile {
        version: "1".to_string(),
        configs: configs
            .iter()
            .map(|config| DedupYaml {
                strategy: config.strategy.clone(),
                expression: config.expression.clone(),
                keep_policy: config.keep_policy.clone(),
                priority: config.priority,
                enabled: config.enabled,
                storage_type: if config.storage == "global" {
                    "GLOBAL".to_string()
                } else {
                    "SESSION".to_string()
                },
            })
            .collect(),
    };
    serde_yaml::to_string(&file).map_err(|error| format!("去重配置导出失败: {error}"))
}

/// 解析去重配置 YAML。
pub fn parse_dedup(yaml: &str) -> Result<Vec<DedupConfig>, String> {
    #[derive(Deserialize)]
    struct RawFile {
        #[serde(default)]
        configs: Vec<DedupYaml>,
    }
    let raw: RawFile =
        serde_yaml::from_str(yaml).map_err(|error| format!("去重配置 YAML 解析失败: {error}"))?;
    Ok(raw
        .configs
        .into_iter()
        .map(|item| DedupConfig {
            id: 0,
            strategy: item.strategy,
            expression: item.expression,
            keep_policy: item.keep_policy,
            priority: item.priority,
            enabled: item.enabled,
            storage: if item.storage_type == "GLOBAL" {
                "global".to_string()
            } else {
                "project".to_string()
            },
            created_at: String::new(),
        })
        .collect())
}

// ---------- API 提取规则（version "1"，顶层 rules） ----------

#[derive(Serialize)]
struct ApiRulesFile {
    version: String,
    rules: Vec<ApiRuleYaml>,
}

#[derive(Serialize, Deserialize)]
struct ApiRuleYaml {
    #[serde(default)]
    name: String,
    #[serde(default)]
    source: String,
    #[serde(default)]
    method: String,
    #[serde(default)]
    expression: String,
    #[serde(default = "yaml_true")]
    enabled: bool,
    #[serde(default = "yaml_one")]
    priority: i64,
    #[serde(default)]
    remark: String,
}

fn yaml_one() -> i64 {
    1
}

/// 导出 API 规则为参考格式 YAML。
pub fn export_api_rules(rules: &[ApiRule]) -> Result<String, String> {
    let file = ApiRulesFile {
        version: "1".to_string(),
        rules: rules
            .iter()
            .map(|rule| ApiRuleYaml {
                name: rule.name.clone(),
                source: rule.source.clone(),
                method: rule.method.clone(),
                expression: rule.expression.clone(),
                enabled: rule.enabled,
                priority: rule.priority,
                remark: rule.remark.clone(),
            })
            .collect(),
    };
    serde_yaml::to_string(&file).map_err(|error| format!("API 规则导出失败: {error}"))
}

/// 解析 API 规则 YAML；表达式为空的条目跳过（对标参考）。
pub fn parse_api_rules(yaml: &str) -> Result<Vec<ApiRule>, String> {
    #[derive(Deserialize)]
    struct RawFile {
        #[serde(default)]
        rules: Vec<ApiRuleYaml>,
    }
    let raw: RawFile =
        serde_yaml::from_str(yaml).map_err(|error| format!("API 规则 YAML 解析失败: {error}"))?;
    Ok(raw
        .rules
        .into_iter()
        .filter(|rule| !rule.expression.trim().is_empty())
        .map(|rule| ApiRule {
            id: 0,
            name: rule.name,
            source: rule.source,
            method: rule.method,
            expression: rule.expression,
            enabled: rule.enabled,
            priority: rule.priority,
            remark: rule.remark,
            global: false,
            created_at: String::new(),
        })
        .collect())
}

#[cfg(test)]
#[path = "yaml_io_tests.rs"]
mod yaml_io_tests;
