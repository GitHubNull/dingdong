use super::config::{HttpMatchReplaceRule, HttpRuleItem, MatchReplaceType};

/// Burp 同款预置规则，首次使用时全部禁用。
pub fn default_http_rules() -> Vec<HttpMatchReplaceRule> {
    vec![
        HttpMatchReplaceRule {
            id: String::new(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Emulate Android".to_string(),
            match_expression: "^User-Agent:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: "User-Agent: Mozilla/5.0 (Linux; Android 10; Pixel)".to_string(),
            comment: "模拟 Android 设备".to_string(),
        },
        HttpMatchReplaceRule {
            id: String::new(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Require non-cached response".to_string(),
            match_expression: "^If-Modified-Since:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 If-Modified-Since 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: String::new(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Require non-cached response (ETag)".to_string(),
            match_expression: "^If-None-Match:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 If-None-Match 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: String::new(),
            enabled: false,
            item: HttpRuleItem::RequestHeader,
            name: "Hide Referer header".to_string(),
            match_expression: "^Referer:.*$".to_string(),
            match_type: MatchReplaceType::Regex,
            replace_expression: String::new(),
            comment: "删除 Referer 头".to_string(),
        },
        HttpMatchReplaceRule {
            id: String::new(),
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
