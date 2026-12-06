//! 自动化测试 Scope：自定义 URL 通配条目 + 可选叠加叮咚目标域。
//! 通配语义对标 repeaterManger ScopeEntry：`.` 转义、`*`→`.*`、`?`→`.`、全串匹配。

use serde::{Deserialize, Serialize};

/// Scope 条目（authz_scope_entries 表）。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzScopeEntry {
    #[serde(default)]
    pub id: i64,
    #[serde(default)]
    pub name: String,
    pub url_pattern: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub created_at: String,
}

fn default_true() -> bool {
    true
}

impl Default for AuthzScopeEntry {
    fn default() -> Self {
        Self {
            id: 0,
            name: String::new(),
            url_pattern: String::new(),
            enabled: true,
            description: String::new(),
            created_at: String::new(),
        }
    }
}

impl AuthzScopeEntry {
    /// 通配模式转正则并全串匹配 URL（对标参考 `String.matches` 语义）。
    pub fn matches(&self, url: &str) -> bool {
        wildcard_full_match(&self.url_pattern, url)
    }
}

/// 通配符全串匹配：`*` 任意串、`?` 单字符、其余字符按字面值（`.` 转义）。
pub fn wildcard_full_match(pattern: &str, url: &str) -> bool {
    let mut regex = String::with_capacity(pattern.len() * 2 + 2);
    regex.push('^');
    for ch in pattern.chars() {
        match ch {
            '*' => regex.push_str(".*"),
            '?' => regex.push('.'),
            _ => regex.push_str(&regex::escape(&ch.to_string())),
        }
    }
    regex.push('$');
    regex::Regex::new(&regex)
        .map(|compiled| compiled.is_match(url))
        .unwrap_or(false)
}

/// 条目集合判定：任一启用条目命中即 in-scope；无启用条目时不放行（自动测试静默跳过）。
pub fn any_entry_matches(entries: &[AuthzScopeEntry], url: &str) -> bool {
    entries
        .iter()
        .any(|entry| entry.enabled && entry.matches(url))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wildcard_semantics() {
        assert!(wildcard_full_match(
            "*.example.com/api/*",
            "https://a.example.com/api/users"
        ));
        assert!(wildcard_full_match("*example.com*", "http://example.com/"));
        assert!(!wildcard_full_match(
            "*.example.com/api/*",
            "https://a.example.com/web/x"
        ));
        assert!(wildcard_full_match("https://a.com/?", "https://a.com/1"));
        assert!(!wildcard_full_match("https://a.com/?", "https://a.com/12"));
        // 点号按字面
        assert!(wildcard_full_match("aXb", "aXb"));
        assert!(wildcard_full_match("a.b", "a.b"));
        assert!(!wildcard_full_match("a.b", "axb"));
    }
}
