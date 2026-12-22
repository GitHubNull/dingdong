use serde::{Deserialize, Serialize};

use super::MatchFilterConfig;

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterRequestConfig {
    #[serde(rename = "advancedSearch", default)]
    pub search: AdvancedSearchConfig,
    #[serde(default)]
    pub in_scope_only: bool,
    #[serde(default)]
    pub script: ScriptFilterConfig,
    #[serde(rename = "match", default)]
    pub match_config: MatchFilterConfig,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdvancedSearchConfig {
    #[serde(default)]
    pub term: String,
    #[serde(default)]
    pub regex: bool,
    #[serde(default)]
    pub case_sensitive: bool,
    #[serde(default)]
    pub whole_word: bool,
    #[serde(default)]
    pub negative: bool,
    #[serde(default)]
    pub fields: AdvancedSearchFields,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdvancedSearchFields {
    #[serde(default = "default_true")]
    pub url: bool,
    #[serde(default)]
    pub request_headers: bool,
    #[serde(default)]
    pub response_headers: bool,
    #[serde(default)]
    pub request_body: bool,
    #[serde(default)]
    pub response_body: bool,
    #[serde(default)]
    pub note: bool,
}

impl Default for AdvancedSearchFields {
    fn default() -> Self {
        Self {
            url: true,
            request_headers: false,
            response_headers: false,
            request_body: false,
            response_body: false,
            note: false,
        }
    }
}

impl AdvancedSearchFields {
    pub fn needs_bodies(&self) -> bool {
        self.request_body || self.response_body
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptFilterConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterResult {
    pub operation_id: String,
    pub matched_ids: Vec<i64>,
    pub failed_ids: Vec<i64>,
    pub warnings: Vec<String>,
    pub scope_revision: u64,
    pub stats: FilterStats,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterStats {
    pub total: usize,
    pub matched: usize,
    pub failed: usize,
    pub duration_ms: u64,
}

const fn default_true() -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deserializes_frontend_contract_and_defaults() {
        let config: FilterRequestConfig = serde_json::from_str(
            r#"{"advancedSearch":{"term":"token","fields":{"requestBody":true}},"inScopeOnly":true,"script":{"enabled":true,"source":"source"}}"#,
        )
        .unwrap();
        assert_eq!(config.search.term, "token");
        assert!(config.search.fields.url);
        assert!(config.search.fields.request_body);
        assert!(config.in_scope_only);
        assert!(config.script.enabled);

        let defaults: FilterRequestConfig = serde_json::from_str("{}").unwrap();
        assert!(defaults.search.fields.url);
        assert!(!defaults.search.fields.response_body);
        assert!(!defaults.match_config.enabled);
        assert_eq!(defaults.match_config.mode, "simple");

        let with_match: FilterRequestConfig = serde_json::from_str(
            r#"{"match":{"enabled":true,"mode":"yaml","simple":"","yaml":"rules: []"}}"#,
        )
        .unwrap();
        assert!(with_match.match_config.enabled);
        assert_eq!(with_match.match_config.mode, "yaml");
    }

    #[test]
    fn result_serializes_camel_case() {
        let result = FilterResult {
            operation_id: "op".to_string(),
            matched_ids: vec![1],
            failed_ids: vec![2],
            warnings: vec![],
            scope_revision: 3,
            stats: FilterStats {
                total: 2,
                matched: 1,
                failed: 1,
                duration_ms: 4,
            },
        };
        let value = serde_json::to_value(result).unwrap();
        assert_eq!(value["operationId"], "op");
        assert_eq!(value["matchedIds"][0], 1);
        assert_eq!(value["scopeRevision"], 3);
        assert_eq!(value["stats"]["durationMs"], 4);
    }
}
