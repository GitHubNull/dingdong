//! 原始 HTTP 请求报文解析：对齐参考 RawHttpParser 的宽松语义。
//! 行结束符统一为 LF；请求行 `METHOD PATH [PROTOCOL]`；Header 保留原始顺序与大小写；
//! 必须存在 Host；方法限制为常见九种。

#[derive(Debug, Clone)]
pub struct ParsedRequest {
    pub headers: Vec<(String, String)>,
    pub body: String,
}

const VALID_METHODS: [&str; 9] = [
    "GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS", "TRACE", "CONNECT",
];

impl ParsedRequest {
    pub fn header(&self, name: &str) -> Option<&str> {
        header_value(&self.headers, name)
    }

    pub fn content_type(&self) -> &str {
        self.header("content-type").unwrap_or("")
    }

    pub fn is_json(&self) -> bool {
        self.content_type()
            .to_ascii_lowercase()
            .contains("application/json")
    }

    pub fn is_xml(&self) -> bool {
        let content_type = self.content_type().to_ascii_lowercase();
        content_type.contains("application/xml") || content_type.contains("text/xml")
    }

    pub fn is_form_urlencoded(&self) -> bool {
        self.content_type()
            .to_ascii_lowercase()
            .contains("application/x-www-form-urlencoded")
    }

    pub fn is_multipart(&self) -> bool {
        self.content_type()
            .to_ascii_lowercase()
            .contains("multipart/form-data")
    }

    /// 方案域名匹配用的主机名：去端口、小写。
    pub fn host_name(&self) -> String {
        let host = self.header("host").unwrap_or("").trim();
        let without_port = match host.rsplit_once(':') {
            Some((name, port))
                if !name.contains(']') && port.chars().all(|ch| ch.is_ascii_digit()) =>
            {
                name
            }
            _ => match host.strip_prefix('[').and_then(|rest| rest.split_once(']')) {
                // IPv6 字面量：[::1]:8080 或 [::1]
                Some((inner, suffix)) if suffix.is_empty() || suffix.starts_with(':') => {
                    return inner.to_ascii_lowercase();
                }
                _ => host,
            },
        };
        without_port.to_ascii_lowercase()
    }
}

pub fn header_value<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.as_str())
}

pub fn parse_raw_http(raw: &str) -> Result<ParsedRequest, String> {
    if raw.trim().is_empty() {
        return Err("报文内容为空".to_string());
    }
    let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
    let lines: Vec<&str> = normalized.split('\n').collect();
    if lines.len() < 2 {
        return Err("报文格式不完整，至少需要请求行和 Header".to_string());
    }

    let request_parts: Vec<&str> = lines[0].split_whitespace().collect();
    if request_parts.len() < 2 {
        return Err("请求行格式错误，应为: METHOD PATH [PROTOCOL]".to_string());
    }
    let method = request_parts[0].to_ascii_uppercase();
    if !VALID_METHODS.contains(&method.as_str()) {
        return Err(format!("不支持的 HTTP 方法: {method}"));
    }

    let mut headers: Vec<(String, String)> = Vec::new();
    let mut body_start = None;
    for (index, line) in lines.iter().enumerate().skip(1) {
        if line.trim().is_empty() {
            body_start = Some(index + 1);
            break;
        }
        if let Some(colon) = line.find(':') {
            if colon > 0 {
                headers.push((
                    line[..colon].trim().to_string(),
                    line[colon + 1..].trim().to_string(),
                ));
            }
        }
    }
    if headers.is_empty() {
        return Err("报文缺少 Header 部分".to_string());
    }
    if header_value(&headers, "host").map_or(true, |host| host.is_empty()) {
        return Err("报文缺少 Host Header".to_string());
    }
    let body = match body_start {
        Some(start) if start < lines.len() => lines[start..].join("\n"),
        _ => String::new(),
    };
    Ok(ParsedRequest { headers, body })
}

#[cfg(test)]
#[path = "parse_tests.rs"]
mod tests;
