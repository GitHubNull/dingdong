//! 插件来源归因：插件经代理发出的请求携带 `X-Dingdong-Plugin: <名称>` 头，
//! 代理在拦截/捕获判定/入库/转发之前剥离该头，并把 source 记为 `plugin:<名称>`。

use std::collections::HashMap;

pub const PLUGIN_SOURCE_HEADER: &str = "x-dingdong-plugin";
const MAX_PLUGIN_NAME_LEN: usize = 64;

/// 从 headers 中取出并移除插件来源头，返回清洗后的 `plugin:<名称>` source 值。
pub fn extract_plugin_source(headers: &mut HashMap<String, String>) -> Option<String> {
    let key = headers
        .keys()
        .find(|key| key.eq_ignore_ascii_case(PLUGIN_SOURCE_HEADER))?
        .clone();
    let raw = headers.remove(&key)?;
    sanitize_plugin_name(&raw).map(|name| format!("plugin:{name}"))
}

fn sanitize_plugin_name(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|ch| !ch.is_control())
        .take(MAX_PLUGIN_NAME_LEN)
        .collect();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_and_removes_header_case_insensitively() {
        let mut headers = HashMap::from([
            ("X-Dingdong-Plugin".to_string(), "demo".to_string()),
            ("host".to_string(), "example.com".to_string()),
        ]);
        assert_eq!(
            extract_plugin_source(&mut headers),
            Some("plugin:demo".to_string())
        );
        assert!(!headers
            .keys()
            .any(|key| key.eq_ignore_ascii_case("x-dingdong-plugin")));
        assert_eq!(headers["host"], "example.com");
    }

    #[test]
    fn matches_lowercase_header_key() {
        let mut headers = HashMap::from([("x-dingdong-plugin".to_string(), "scan".to_string())]);
        assert_eq!(
            extract_plugin_source(&mut headers),
            Some("plugin:scan".to_string())
        );
        assert!(headers.is_empty());
    }

    #[test]
    fn sanitizes_name() {
        let mut headers =
            HashMap::from([("x-dingdong-plugin".to_string(), "  我的插件 \n".to_string())]);
        assert_eq!(
            extract_plugin_source(&mut headers),
            Some("plugin:我的插件".to_string())
        );

        let mut empty = HashMap::from([("x-dingdong-plugin".to_string(), "  \n ".to_string())]);
        assert_eq!(extract_plugin_source(&mut empty), None);
        assert!(empty.is_empty());

        let long = "a".repeat(100);
        let mut truncated = HashMap::from([("x-dingdong-plugin".to_string(), long)]);
        let source = extract_plugin_source(&mut truncated).unwrap();
        assert_eq!(source, format!("plugin:{}", "a".repeat(64)));
    }

    #[test]
    fn returns_none_without_header() {
        let mut headers = HashMap::from([("host".to_string(), "example.com".to_string())]);
        assert_eq!(extract_plugin_source(&mut headers), None);
    }
}
