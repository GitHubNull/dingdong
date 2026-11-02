use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct InterceptRule {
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
    #[serde(default = "default_enabled")]
    pub enabled: bool,
}

fn default_enabled() -> bool {
    true
}

impl InterceptRule {
    pub fn matches(&self, method: &str, url: &str, host: &str, content_type: &str) -> bool {
        if !self.enabled {
            return false;
        }
        if let Some(expected) = &self.method {
            if !expected.eq_ignore_ascii_case(method) {
                return false;
            }
        }
        if let Some(expected) = &self.hostname {
            if !wildcard_match(expected, host) {
                return false;
            }
        }
        if let Some(expected) = &self.content_type {
            if !content_type
                .to_ascii_lowercase()
                .contains(&expected.to_ascii_lowercase())
            {
                return false;
            }
        }
        if !self.pattern.is_empty() && !wildcard_match(&self.pattern, url) {
            return false;
        }
        true
    }

    pub fn matches_ws(&self, url: &str, host: &str, frame_type: &str, direction: &str) -> bool {
        if !self.enabled {
            return false;
        }
        if let Some(expected) = &self.hostname {
            if !wildcard_match(expected, host) {
                return false;
            }
        }
        if let Some(expected) = &self.frame_type {
            if !expected.eq_ignore_ascii_case(frame_type) {
                return false;
            }
        }
        if let Some(expected) = &self.direction {
            if !expected.eq_ignore_ascii_case(direction) {
                return false;
            }
        }
        if !self.pattern.is_empty() && !wildcard_match(&self.pattern, url) {
            return false;
        }
        true
    }
}

pub fn any_rule_matches(
    rules: &[InterceptRule],
    method: &str,
    url: &str,
    host: &str,
    content_type: &str,
) -> bool {
    if rules.is_empty() {
        return true;
    }
    rules
        .iter()
        .any(|rule| rule.matches(method, url, host, content_type))
}

pub fn any_ws_rule_matches(
    rules: &[InterceptRule],
    url: &str,
    host: &str,
    frame_type: &str,
    direction: &str,
) -> bool {
    if rules.is_empty() {
        return true;
    }
    rules
        .iter()
        .any(|rule| rule.matches_ws(url, host, frame_type, direction))
}

fn wildcard_match(pattern: &str, value: &str) -> bool {
    let pattern: Vec<char> = pattern.chars().collect();
    let value: Vec<char> = value.chars().collect();
    let (mut p, mut v) = (0usize, 0usize);
    let (mut star, mut mark) = (None, 0usize);

    while v < value.len() {
        if p < pattern.len() && (pattern[p] == '?' || pattern[p] == value[v]) {
            p += 1;
            v += 1;
        } else if p < pattern.len() && pattern[p] == '*' {
            star = Some(p);
            mark = v;
            p += 1;
        } else if let Some(star_index) = star {
            p = star_index + 1;
            mark += 1;
            v = mark;
        } else {
            return false;
        }
    }

    while p < pattern.len() && pattern[p] == '*' {
        p += 1;
    }
    p == pattern.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wildcard_matches_url_patterns() {
        assert!(wildcard_match(
            "https://example.com/*",
            "https://example.com/a"
        ));
        assert!(wildcard_match("*api*", "https://example.com/api/users"));
        assert!(!wildcard_match(
            "https://other.com/*",
            "https://example.com/a"
        ));
    }

    #[test]
    fn empty_rules_match_everything() {
        assert!(any_rule_matches(&[], "GET", "https://x", "x", ""));
    }

    #[test]
    fn filters_by_method_and_host() {
        let rule = InterceptRule {
            pattern: "*".to_string(),
            method: Some("POST".to_string()),
            hostname: Some("*.example.com".to_string()),
            enabled: true,
            ..Default::default()
        };
        assert!(rule.matches("POST", "https://a.example.com/x", "a.example.com", ""));
        assert!(!rule.matches("GET", "https://a.example.com/x", "a.example.com", ""));
        assert!(!rule.matches("POST", "https://other.com/x", "other.com", ""));
    }

    #[test]
    fn matches_websocket_frames() {
        let rule = InterceptRule {
            pattern: "wss://*.example.com/ws".to_string(),
            hostname: Some("*.example.com".to_string()),
            frame_type: Some("text".to_string()),
            direction: Some("c2s".to_string()),
            enabled: true,
            ..Default::default()
        };
        assert!(rule.matches_ws("wss://api.example.com/ws", "api.example.com", "text", "c2s"));
        assert!(!rule.matches_ws(
            "wss://api.example.com/ws",
            "api.example.com",
            "binary",
            "c2s"
        ));
        assert!(!rule.matches_ws("wss://api.example.com/ws", "api.example.com", "text", "s2c"));
        assert!(!rule.matches_ws("wss://other.com/ws", "other.com", "text", "c2s"));
    }

    #[test]
    fn empty_ws_rules_match_every_frame_type() {
        assert!(any_ws_rule_matches(&[], "wss://x/ws", "x", "binary", "s2c"));
    }
}
