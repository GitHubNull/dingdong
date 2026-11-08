//! 目标主机通配模式：`*` 匹配任意字符序列、`?` 匹配除 `.` 外的单个字符，
//! 大小写不敏感；模式可带 `:port` 后缀限定端口（省略时匹配任意端口）。
//! 与 Burp 语义一致：`*` 单独使用匹配全部主机；`*.example.com` 只匹配子域。

const SEPARATORS: [char; 2] = ['*', '?'];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HostPattern {
    pattern: String,
    port: Option<u16>,
}

impl HostPattern {
    /// 解析并校验模式；非法模式返回错误（中文消息可直接展示）。
    pub fn parse(raw: &str) -> Result<Self, String> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err("目标主机不能为空".to_string());
        }
        if trimmed.len() > 253 {
            return Err("目标主机过长（最多 253 字符）".to_string());
        }
        if trimmed
            .chars()
            .any(|c| c.is_whitespace() || c == '/' || c == '\\')
        {
            return Err(format!("目标主机包含非法字符: {trimmed}"));
        }
        let (host, port) = match trimmed.rsplit_once(':') {
            Some((host, port_text)) => {
                let port = port_text
                    .parse::<u16>()
                    .map_err(|_| format!("目标主机端口无效: {trimmed}"))?;
                (host, Some(port))
            }
            None => (trimmed, None),
        };
        if host.is_empty() {
            return Err(format!("目标主机缺少主机名: {trimmed}"));
        }
        let host = host.to_lowercase();
        for segment in host.split('.') {
            if segment.is_empty() && host != "*" {
                return Err(format!("目标主机包含空标签: {trimmed}"));
            }
        }
        Ok(Self {
            pattern: host,
            port,
        })
    }

    pub fn matches_any_port(&self, host: &str) -> bool {
        self.port.is_none() && Self::match_host(&self.pattern, host)
    }

    /// 主机（小写）与可选端口是否命中该模式（M3 拨号路径接入后由 tunnel/socks 消费）。
    #[allow(dead_code)]
    pub fn matches(&self, host: &str, port: u16) -> bool {
        if let Some(pattern_port) = self.port {
            if pattern_port != port {
                return false;
            }
        }
        Self::match_host(&self.pattern, host)
    }

    fn match_host(pattern: &str, host: &str) -> bool {
        let host = host.trim_end_matches('.').to_lowercase();
        wildcard_match(pattern.as_bytes(), host.as_bytes())
    }
}

/// 迭代式通配匹配，`?` 不匹配 `.`（与 Burp 一致，防止 `api?.example.com` 吞掉多级域）。
fn wildcard_match(pattern: &[u8], text: &[u8]) -> bool {
    let mut p = 0usize;
    let mut t = 0usize;
    let mut star: Option<usize> = None;
    let mut star_text: usize = 0;
    while t < text.len() {
        if p < pattern.len() && (pattern[p] == text[t] || pattern[p] == b'*') {
            if pattern[p] == b'*' {
                star = Some(p);
                star_text = t;
                p += 1;
                continue;
            }
            p += 1;
            t += 1;
        } else if p < pattern.len() && pattern[p] == b'?' && text[t] != b'.' {
            p += 1;
            t += 1;
        } else if let Some(star_index) = star {
            p = star_index + 1;
            star_text += 1;
            t = star_text;
        } else {
            return false;
        }
    }
    while p < pattern.len() && pattern[p] == b'*' {
        p += 1;
    }
    p == pattern.len()
}

/// 模式中是否包含通配符。
pub fn has_wildcard(pattern: &str) -> bool {
    pattern.chars().any(|c| SEPARATORS.contains(&c))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(raw: &str) -> HostPattern {
        HostPattern::parse(raw).unwrap()
    }

    #[test]
    fn bare_wildcard_matches_everything() {
        let pattern = parse("*");
        assert!(pattern.matches("anything.example.com", 443));
        assert!(pattern.matches("localhost", 8080));
    }

    #[test]
    fn prefix_wildcard_matches_subdomains_only() {
        let pattern = parse("*.example.com");
        assert!(pattern.matches("api.example.com", 443));
        assert!(pattern.matches("a.b.example.com", 443));
        assert!(!pattern.matches("example.com", 443));
        assert!(!pattern.matches("badexample.com", 443));
    }

    #[test]
    fn question_mark_does_not_match_dot() {
        let pattern = parse("api?.example.com");
        assert!(pattern.matches("api1.example.com", 443));
        assert!(!pattern.matches("api.example.com", 443));
        assert!(!pattern.matches("api1.sub.example.com", 443));
    }

    #[test]
    fn port_scoped_pattern_requires_port_match() {
        let pattern = parse("example.com:8443");
        assert!(pattern.matches("example.com", 8443));
        assert!(!pattern.matches("example.com", 443));
        assert!(parse("*.example.com:8080").matches("a.example.com", 8080));
    }

    #[test]
    fn case_insensitive_and_trailing_dot_tolerant() {
        let pattern = parse("*.EXAMPLE.com");
        assert!(pattern.matches("API.Example.COM.", 443));
    }

    #[test]
    fn suffix_wildcard_matches_endings() {
        let pattern = parse("api.*.com");
        assert!(pattern.matches("api.example.com", 443));
        assert!(!pattern.matches("api.example.org", 443));
    }

    #[test]
    fn rejects_invalid_patterns() {
        assert!(HostPattern::parse("").is_err());
        assert!(HostPattern::parse("  ").is_err());
        assert!(HostPattern::parse("bad host").is_err());
        assert!(HostPattern::parse("a/b").is_err());
        assert!(HostPattern::parse("host:notaport").is_err());
        assert!(HostPattern::parse(":8080").is_err());
        assert!(HostPattern::parse("a..b").is_err());
        assert!(HostPattern::parse(&"x".repeat(254)).is_err());
    }

    #[test]
    fn has_wildcard_detection() {
        assert!(has_wildcard("*.example.com"));
        assert!(has_wildcard("api?.example.com"));
        assert!(!has_wildcard("example.com"));
    }
}
