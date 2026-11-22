use super::config::{HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType};

/// Burp 同款预置规则，首次使用时全部禁用。
/// 固定 id 与前端 services/api/proxyAutoTypes.ts 的 defaultProxyAutoHttpRules 保持一致。
pub fn default_http_rules() -> Vec<HttpMatchReplaceRule> {
    vec![
        HttpMatchReplaceRule {
            id: "preset-emulate-android".to_string(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Emulate Android".to_string(),
            match_expression: "^User-Agent:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: "User-Agent: Mozilla/5.0 (Linux; Android 10; Pixel)".to_string(),
            comment: "模拟 Android 设备".to_string(),
        },
        HttpMatchReplaceRule {
            id: "preset-require-non-cached".to_string(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Require non-cached response".to_string(),
            match_expression: "^If-Modified-Since:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 If-Modified-Since 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: "preset-require-non-cached-etag".to_string(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Require non-cached response (ETag)".to_string(),
            match_expression: "^If-None-Match:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 If-None-Match 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: "preset-hide-referer".to_string(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Hide Referer header".to_string(),
            match_expression: "^Referer:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 Referer 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: "preset-require-non-compressed".to_string(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Require non-compressed response".to_string(),
            match_expression: "^Accept-Encoding:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 Accept-Encoding 头".to_string(),
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_rules_have_unique_ids() {
        let rules = default_http_rules();
        let mut ids = rules
            .iter()
            .map(|rule| rule.id.as_str())
            .collect::<Vec<_>>();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), rules.len(), "预置规则 id 必须非空且两两唯一");
        assert!(rules.iter().all(|rule| !rule.id.is_empty()));
    }
}
