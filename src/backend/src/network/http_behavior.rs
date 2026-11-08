//! HTTP 行为判定：流式响应（URL 前缀表 / 高级 Scope）、100-continue 剥头、
//! 重定向类型识别（3xx/Refresh/meta refresh/JavaScript 驱动）。

use std::collections::HashMap;

use http::{HeaderMap, StatusCode};
use url::Url;

use crate::network::settings::{NetworkSettings, RedirectTypes};
use crate::scope::ScopeConfig;

/// 流式响应判定：URL 前缀表（可含子域）或目标域 Scope 含入规则。
pub fn is_streaming(settings: &NetworkSettings, scope: &ScopeConfig, url: &str) -> bool {
    let streaming = &settings.http.streaming;
    if streaming.use_advanced_scope_control {
        return scope_allows(scope, url);
    }
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    streaming
        .rules
        .iter()
        .filter(|rule| rule.enabled)
        .any(|rule| prefix_matches(&rule.prefix, &parsed, rule.include_subdomains))
}

fn prefix_matches(prefix: &str, url: &Url, include_subdomains: bool) -> bool {
    let prefix = prefix.trim();
    if prefix.is_empty() {
        return false;
    }
    if !include_subdomains {
        return url.as_str().starts_with(prefix);
    }
    let Ok(pattern) = Url::parse(prefix) else {
        return false;
    };
    if pattern.scheme() != url.scheme() {
        return false;
    }
    let Some(pattern_host) = pattern.host_str() else {
        return false;
    };
    let Some(host) = url.host_str() else {
        return false;
    };
    let host_matches = host.eq_ignore_ascii_case(pattern_host)
        || host
            .to_ascii_lowercase()
            .ends_with(&format!(".{}", pattern_host.to_ascii_lowercase()));
    if !host_matches {
        return false;
    }
    let url_path = match url.query() {
        Some(query) => format!("{}?{query}", url.path()),
        None => url.path().to_string(),
    };
    url_path.starts_with(pattern.path())
}

fn scope_allows(scope: &ScopeConfig, url: &str) -> bool {
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let host = host.to_ascii_lowercase();
    let host_in = |rule: &crate::scope::ScopeRule| {
        if !rule.enabled {
            return false;
        }
        let Ok(pattern) = Url::parse(rule.prefix.trim()) else {
            return false;
        };
        let Some(pattern_host) = pattern.host_str() else {
            return false;
        };
        let pattern_host = pattern_host.to_ascii_lowercase();
        host == pattern_host || host.ends_with(&format!(".{pattern_host}"))
    };
    scope.includes.iter().any(host_in) && !scope.excludes.iter().any(host_in)
}

/// Remove 100 Continue headers / 不启用 Understand：剥除发往上游的 Expect 头，
/// 上游因此不会返回 100 中间响应（hyper 仍会就地应答客户端）。
pub fn should_strip_expect(settings: &NetworkSettings) -> bool {
    settings.http.status_100.remove_expect_header || !settings.http.status_100.understand
}

pub fn apply_status_100(settings: &NetworkSettings, headers: &mut HeaderMap) {
    if should_strip_expect(settings) {
        headers.remove(http::header::EXPECT);
    }
}

/// 依据允许的重定向类型识别下一个跳转目标（返回绝对 URL）。
pub fn redirect_target(
    redirects: &RedirectTypes,
    base: &Url,
    status: StatusCode,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> Option<Url> {
    let location = header_text(headers, "location");
    let is_3xx = status.is_redirection();
    if is_3xx && redirects.status_3xx_location {
        if let Some(location) = location {
            return resolve(base, &location);
        }
    }
    if redirects.any_status_location {
        if let Some(location) = location {
            return resolve(base, &location);
        }
    }
    if redirects.refresh_header {
        if let Some(refresh) = header_text(headers, "refresh") {
            if let Some(target) = parse_refresh_value(&refresh) {
                return resolve(base, &target);
            }
        }
    }
    let content_type = header_text(headers, "content-type")
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !content_type.contains("html") && !content_type.is_empty() {
        return None;
    }
    let text = String::from_utf8_lossy(body);
    if redirects.meta_refresh {
        if let Some(target) = parse_meta_refresh(&text) {
            return resolve(base, &target);
        }
    }
    if redirects.javascript_driven {
        if let Some(target) = parse_javascript_redirect(&text) {
            return resolve(base, &target);
        }
    }
    None
}

fn header_text(headers: &HashMap<String, String>, name: &str) -> Option<String> {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.clone())
}

fn resolve(base: &Url, target: &str) -> Option<Url> {
    let target = target.trim();
    if target.is_empty() {
        return None;
    }
    Url::parse(target).ok().or_else(|| base.join(target).ok())
}

fn parse_refresh_value(value: &str) -> Option<String> {
    // 形如 "0; url=http://example.com" 或 "5;URL='/path'"
    let (_, rest) = value.split_once(';')?;
    let rest = rest.trim();
    let lower = rest.to_ascii_lowercase();
    let url_part = if let Some(stripped) = lower.strip_prefix("url=") {
        &rest[rest.len() - stripped.len()..]
    } else {
        rest
    };
    Some(url_part.trim().trim_matches(['"', '\'']).to_string())
}

fn parse_meta_refresh(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let mut cursor = 0;
    while let Some(position) = lower[cursor..].find("http-equiv") {
        let start = cursor + position;
        let window_end = (start + 256).min(html.len());
        let window_lower = &lower[start..window_end];
        if window_lower.contains("refresh") {
            if let Some(content_position) = window_lower.find("content=") {
                let content_start = start + content_position + "content=".len();
                let content = &html[content_start..window_end];
                let content = content.trim_start_matches(['"', '\'']);
                let end = content.find(['"', '\'']).unwrap_or(content.len());
                if let Some(target) = parse_refresh_value(&content[..end]) {
                    return Some(target);
                }
            }
        }
        cursor = start + "http-equiv".len();
    }
    None
}

fn parse_javascript_redirect(html: &str) -> Option<String> {
    for pattern in ["location.href", "location.replace", "window.location"] {
        let mut cursor = 0;
        while let Some(position) = html[cursor..].find(pattern) {
            let start = cursor + position + pattern.len();
            let window_end = (start + 256).min(html.len());
            let window = &html[start..window_end];
            if let Some(equals) = window.find('=') {
                let after = window[equals + 1..].trim_start();
                let quote = after.chars().next()?;
                if quote == '"' || quote == '\'' {
                    let rest = &after[1..];
                    if let Some(end) = rest.find(quote) {
                        let target = rest[..end].trim();
                        if target.starts_with("http://")
                            || target.starts_with("https://")
                            || target.starts_with('/')
                        {
                            return Some(target.to_string());
                        }
                    }
                }
            }
            if let Some(open) = window.find('(') {
                let after = window[open + 1..].trim_start();
                let quote = after.chars().next()?;
                if quote == '"' || quote == '\'' {
                    let rest = &after[1..];
                    if let Some(end) = rest.find(quote) {
                        let target = rest[..end].trim();
                        if target.starts_with("http://")
                            || target.starts_with("https://")
                            || target.starts_with('/')
                        {
                            return Some(target.to_string());
                        }
                    }
                }
            }
            cursor = start;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::settings::{NetworkSettings, StreamingRule};
    use crate::scope::ScopeConfig;
    use http::HeaderValue;
    fn settings_with_rules(rules: Vec<StreamingRule>) -> NetworkSettings {
        let mut settings = NetworkSettings::default();
        settings.http.streaming.rules = rules;
        settings
    }

    #[test]
    fn streaming_prefix_match_and_subdomains() {
        let settings = settings_with_rules(vec![StreamingRule {
            prefix: "https://example.com/events".into(),
            include_subdomains: false,
            ..Default::default()
        }]);
        let scope = ScopeConfig::default();
        assert!(is_streaming(
            &settings,
            &scope,
            "https://example.com/events/stream"
        ));
        assert!(!is_streaming(
            &settings,
            &scope,
            "https://api.example.com/events"
        ));

        let mut settings = settings_with_rules(vec![StreamingRule {
            prefix: "https://example.com/events".into(),
            include_subdomains: true,
            ..Default::default()
        }]);
        settings.http.streaming.use_advanced_scope_control = false;
        assert!(is_streaming(
            &settings,
            &scope,
            "https://api.example.com/events/x"
        ));
        assert!(!is_streaming(&settings, &scope, "https://other.org/events"));
    }

    #[test]
    fn streaming_advanced_scope_uses_include_exclude() {
        let mut settings = NetworkSettings::default();
        settings.http.streaming.use_advanced_scope_control = true;
        let mut scope = ScopeConfig::default();
        scope.includes = vec![crate::scope::ScopeRule {
            id: "a".into(),
            enabled: true,
            prefix: "https://in-scope.test/".into(),
            ..Default::default()
        }];
        scope.excludes = vec![crate::scope::ScopeRule {
            id: "b".into(),
            enabled: true,
            prefix: "https://skip.in-scope.test/".into(),
            ..Default::default()
        }];
        assert!(is_streaming(
            &settings,
            &scope,
            "https://sub.in-scope.test/api"
        ));
        assert!(!is_streaming(
            &settings,
            &scope,
            "https://skip.in-scope.test/api"
        ));
        assert!(!is_streaming(&settings, &scope, "https://other.test/"));
    }

    #[test]
    fn status_100_strips_expect_header_when_enabled() {
        let mut settings = NetworkSettings::default();
        let mut headers = HeaderMap::new();
        headers.insert(
            http::header::EXPECT,
            HeaderValue::from_static("100-continue"),
        );
        apply_status_100(&settings, &mut headers);
        assert!(headers.contains_key(http::header::EXPECT));
        settings.http.status_100.remove_expect_header = true;
        apply_status_100(&settings, &mut headers);
        assert!(!headers.contains_key(http::header::EXPECT));
    }

    fn text_headers(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect()
    }

    #[test]
    fn redirects_3xx_location() {
        let redirects = RedirectTypes::default();
        let base = Url::parse("https://example.com/a").unwrap();
        let headers = text_headers(&[("Location", "/next")]);
        let target = redirect_target(&redirects, &base, StatusCode::FOUND, &headers, b"").unwrap();
        assert_eq!(target.as_str(), "https://example.com/next");
    }

    #[test]
    fn redirects_refresh_header_and_meta() {
        let redirects = RedirectTypes::default();
        let base = Url::parse("https://example.com/").unwrap();
        let headers = text_headers(&[("Refresh", "0; url=https://next.example/")]);
        let target = redirect_target(&redirects, &base, StatusCode::OK, &headers, b"").unwrap();
        assert_eq!(target.as_str(), "https://next.example/");

        let meta_body =
            br#"<html><head><meta http-equiv="refresh" content="0;url=/meta"></head></html>"#;
        let target = redirect_target(
            &redirects,
            &base,
            StatusCode::OK,
            &HashMap::new(),
            meta_body,
        )
        .unwrap();
        assert_eq!(target.as_str(), "https://example.com/meta");
    }

    #[test]
    fn javascript_redirect_disabled_by_default() {
        let redirects = RedirectTypes::default();
        let base = Url::parse("https://example.com/").unwrap();
        let body = br#"<script>window.location="https://js.example/"</script>"#;
        assert!(
            redirect_target(&redirects, &base, StatusCode::OK, &HashMap::new(), body).is_none()
        );
        let enabled = RedirectTypes {
            javascript_driven: true,
            ..Default::default()
        };
        let target =
            redirect_target(&enabled, &base, StatusCode::OK, &HashMap::new(), body).unwrap();
        assert_eq!(target.as_str(), "https://js.example/");
    }

    #[test]
    fn any_status_location_requires_enable() {
        let base = Url::parse("https://example.com/").unwrap();
        let headers = text_headers(&[("Location", "/x")]);
        let mut redirects = RedirectTypes::default();
        assert!(redirect_target(&redirects, &base, StatusCode::OK, &headers, b"").is_none());
        redirects.any_status_location = true;
        assert!(redirect_target(&redirects, &base, StatusCode::OK, &headers, b"").is_some());
    }
}
