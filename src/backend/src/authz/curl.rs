//! cURL 复现命令构建（报告导出用）。

/// 由请求方法/URL/请求头文本/body 构建等价 cURL 命令。
pub fn build_curl(method: &str, url: &str, headers_text: &str, body: &[u8]) -> String {
    let mut parts = vec![format!("curl -X {}", shell_escape(method))];
    parts.push(shell_escape(url));
    for line in headers_text.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        parts.push(format!("-H {}", shell_escape(line)));
    }
    if !body.is_empty() {
        if let Ok(text) = std::str::from_utf8(body) {
            parts.push(format!("--data-raw {}", shell_escape(text)));
        } else {
            parts.push(format!("--data-binary {}", shell_escape("<binary body>")));
        }
    }
    parts.join(" \\\n  ")
}

fn shell_escape(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_multiline_curl() {
        let curl = build_curl(
            "POST",
            "https://a.com/api",
            "Host: a.com\nCookie: sid=1",
            b"x=1",
        );
        assert!(curl.contains("curl -X 'POST'"));
        assert!(curl.contains("-H 'Cookie: sid=1'"));
        assert!(curl.contains("--data-raw 'x=1'"));
    }
}
