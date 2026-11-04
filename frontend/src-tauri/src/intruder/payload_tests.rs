//! payload.rs 的表驱动测试（行数门禁拆分）。

#[cfg(test)]
mod tests {
    use super::super::payload::*;
    use crate::dto::{PayloadKind, PayloadSetConfig, ProcessingRule, ProcessingRuleType};

    fn set(kind: PayloadKind, config: serde_json::Value) -> PayloadSetConfig {
        PayloadSetConfig {
            kind,
            config,
            processing: Vec::new(),
            url_encode_chars: None,
        }
    }

    fn rule(rule_type: ProcessingRuleType, args: &[&str]) -> ProcessingRule {
        ProcessingRule {
            rule_type,
            args: args.iter().map(|arg| arg.to_string()).collect(),
            enabled: true,
        }
    }

    #[test]
    fn expands_simple_list() {
        let expanded = expand_set(&set(
            PayloadKind::SimpleList,
            serde_json::json!({ "items": ["a", "b"] }),
        ))
        .unwrap();
        assert_eq!(expanded, vec!["a".to_string(), "b".to_string()]);
    }

    #[test]
    fn expands_numbers_decimal_and_hex() {
        let decimal = expand_set(&set(
            PayloadKind::Numbers,
            serde_json::json!({ "from": 1, "to": 4, "step": 1 }),
        ))
        .unwrap();
        assert_eq!(decimal, vec!["1", "2", "3", "4"]);
        let hex = expand_set(&set(
            PayloadKind::Numbers,
            serde_json::json!({ "from": 255, "to": 255, "step": 1, "format": "hex" }),
        ))
        .unwrap();
        assert_eq!(hex, vec!["ff".to_string()]);
    }

    #[test]
    fn expands_numbers_descending() {
        let expanded = expand_set(&set(
            PayloadKind::Numbers,
            serde_json::json!({ "from": 3, "to": 1, "step": -1 }),
        ))
        .unwrap();
        assert_eq!(expanded, vec!["3", "2", "1"]);
    }

    #[test]
    fn expands_dates_with_step() {
        let expanded = expand_set(&set(
            PayloadKind::Dates,
            serde_json::json!({
                "from": "2026-01-01",
                "to": "2026-01-03",
                "stepAmount": 1,
                "stepUnit": "days",
                "format": "%Y%m%d"
            }),
        ))
        .unwrap();
        assert_eq!(expanded, vec!["20260101", "20260102", "20260103"]);
    }

    #[test]
    fn expands_brute_forcer() {
        let expanded = expand_set(&set(
            PayloadKind::BruteForcer,
            serde_json::json!({ "charset": "ab", "minLength": 1, "maxLength": 2 }),
        ))
        .unwrap();
        assert_eq!(
            expanded,
            vec!["a", "b", "aa", "ab", "ba", "bb"]
                .into_iter()
                .map(str::to_string)
                .collect::<Vec<_>>()
        );
    }

    #[test]
    fn brute_forcer_rejects_unbounded_sets() {
        let result = expand_set(&set(
            PayloadKind::BruteForcer,
            serde_json::json!({ "charset": "abcdefghijklmnopqrstuvwxyz", "minLength": 1, "maxLength": 8 }),
        ));
        assert!(result.is_err());
    }

    #[test]
    fn expands_null_payloads() {
        let expanded = expand_set(&set(
            PayloadKind::NullPayloads,
            serde_json::json!({ "count": 3 }),
        ))
        .unwrap();
        assert_eq!(expanded, vec![String::new(); 3]);
    }

    #[test]
    fn expands_case_modification() {
        let config = |mode: &str| {
            set(
                PayloadKind::CaseModification,
                serde_json::json!({ "items": ["admin user"], "mode": mode }),
            )
        };
        assert_eq!(expand_set(&config("upper")).unwrap(), vec!["ADMIN USER"]);
        assert_eq!(expand_set(&config("lower")).unwrap(), vec!["admin user"]);
        assert_eq!(
            expand_set(&config("properName")).unwrap(),
            vec!["Admin User"]
        );
        assert_eq!(
            expand_set(&config("alternateCase")).unwrap(),
            vec!["aDmIn uSeR"]
        );
    }

    #[test]
    fn expands_character_substitution() {
        let expanded = expand_set(&set(
            PayloadKind::CharacterSubstitution,
            serde_json::json!({
                "items": ["password", "leet"],
                "pairs": [["a", "4"], ["e", "3"]]
            }),
        ))
        .unwrap();
        assert_eq!(expanded, vec!["p4ssword".to_string(), "l33t".to_string()]);
    }

    #[test]
    fn applies_processing_chain() {
        let rules = vec![
            rule(ProcessingRuleType::Prefix, &["pre-"]),
            rule(ProcessingRuleType::Suffix, &["-post"]),
            rule(ProcessingRuleType::Urlencode, &[]),
            rule(ProcessingRuleType::Base64encode, &[]),
            rule(ProcessingRuleType::Base64decode, &[]),
            rule(ProcessingRuleType::Replace, &["pre-", "x"]),
        ];
        assert_eq!(apply_processing("a b", &rules), "xa%20b-post".to_string());
    }
}
