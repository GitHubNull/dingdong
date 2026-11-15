use serde::Deserialize;

use super::rules::{
    BooleanOperator, InterceptConfig, InterceptHttpRule, MatchRelationship, MatchType,
};

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LegacyRulesFile {
    #[serde(default)]
    pub rules: Vec<LegacyRule>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LegacyRule {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub pattern: String,
    #[serde(default)]
    pub method: Option<String>,
    #[serde(default)]
    pub hostname: Option<String>,
    #[serde(default)]
    pub content_type: Option<String>,
    #[serde(default)]
    pub frame_type: Option<String>,
    #[serde(default)]
    pub direction: Option<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_true() -> bool {
    true
}

pub struct Migration {
    pub config: InterceptConfig,
    pub warning: Option<String>,
}

pub fn migrate_v1(file: &LegacyRulesFile) -> Migration {
    let mut rules = Vec::new();
    let mut warnings = Vec::new();
    for (index, legacy) in file.rules.iter().enumerate() {
        let has_ws_filter = legacy.frame_type.is_some() || legacy.direction.is_some();
        let mut conditions = Vec::new();
        if let Some(hostname) = legacy.hostname.as_deref().filter(|v| !v.is_empty()) {
            conditions.push((MatchType::DomainName, glob_to_regex(hostname, true)));
        }
        if let Some(method) = legacy.method.as_deref().filter(|v| !v.is_empty()) {
            conditions.push((
                MatchType::HttpMethod,
                format!("(?i)^{}$", regex::escape(method)),
            ));
        }
        if let Some(content_type) = legacy.content_type.as_deref().filter(|v| !v.is_empty()) {
            conditions.push((
                MatchType::ContentTypeHeader,
                format!("(?i){}", regex::escape(content_type)),
            ));
        }
        if !legacy.pattern.is_empty() {
            conditions.push((MatchType::Url, glob_to_regex(&legacy.pattern, true)));
        }
        if conditions.is_empty() {
            if has_ws_filter {
                warnings.push(format!("旧规则 {} 仅含 WebSocket 筛选，已丢弃", index + 1));
                continue;
            }
            conditions.push((MatchType::Url, ".*".to_string()));
        } else if has_ws_filter {
            warnings.push(format!(
                "旧规则 {} 的 WebSocket 帧类型/方向筛选无法迁移，已忽略",
                index + 1
            ));
        }
        let joins_previous_rule = !rules.is_empty();
        for (condition_index, (match_type, condition)) in conditions.into_iter().enumerate() {
            let operator = if condition_index == 0 && joins_previous_rule {
                BooleanOperator::Or
            } else {
                BooleanOperator::And
            };
            rules.push(InterceptHttpRule {
                id: if condition_index == 0 {
                    legacy.id.clone()
                } else {
                    format!("{}-{}", legacy.id, condition_index + 1)
                },
                enabled: legacy.enabled,
                operator,
                match_type,
                relationship: MatchRelationship::Matches,
                condition,
            });
        }
    }
    let mut config = InterceptConfig::default();
    config.request.rules = rules;
    let warning = if warnings.is_empty() {
        "旧版拦截规则已迁移为 v2（通配符转正则）".to_string()
    } else {
        format!(
            "旧版拦截规则已迁移为 v2（通配符转正则）：{}",
            warnings.join("；")
        )
    };
    Migration {
        config,
        warning: Some(warning),
    }
}

fn glob_to_regex(pattern: &str, anchor: bool) -> String {
    let mut output = regex::escape(pattern);
    output = output.replace(r"\*", ".*").replace(r"\?", ".");
    if anchor {
        format!("^{output}$")
    } else {
        output
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_multi_field_rule_to_and_chain_and_or_between_rules() {
        let file = LegacyRulesFile {
            rules: vec![
                LegacyRule {
                    id: "first".to_string(),
                    pattern: "*api*".to_string(),
                    method: Some("post".to_string()),
                    hostname: Some("*.example.com".to_string()),
                    ..LegacyRule::default()
                },
                LegacyRule {
                    id: "second".to_string(),
                    pattern: "https://other.com/*".to_string(),
                    enabled: false,
                    ..LegacyRule::default()
                },
            ],
        };
        let migration = migrate_v1(&file);
        let rules = &migration.config.request.rules;
        assert_eq!(rules.len(), 4);
        assert_eq!(rules[0].operator, BooleanOperator::And);
        assert_eq!(rules[1].operator, BooleanOperator::And);
        assert_eq!(rules[2].operator, BooleanOperator::And);
        assert_eq!(rules[3].operator, BooleanOperator::Or);
        assert!(rules[0].condition.contains(r"\.example\.com$"));
        assert_eq!(rules[2].condition, "^.*api.*$");
        assert!(!rules[3].enabled);
        assert!(migration.warning.unwrap().contains("迁移"));
    }

    #[test]
    fn drops_ws_only_filters_with_warning() {
        let file = LegacyRulesFile {
            rules: vec![LegacyRule {
                id: "ws".to_string(),
                frame_type: Some("text".to_string()),
                direction: Some("c2s".to_string()),
                ..LegacyRule::default()
            }],
        };
        let migration = migrate_v1(&file);
        assert!(migration.config.request.rules.is_empty());
        assert!(migration.warning.unwrap().contains("WebSocket"));
    }
}
