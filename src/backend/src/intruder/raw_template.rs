//! 原始请求模板解析：干净模板文本 → 可执行请求要素。
//! 模板格式：`METHOD URL` 行 + 请求头行 + 空行 + 正文（与前端编辑器一致）。

use std::collections::{HashMap, HashSet};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ParsedRequest {
    pub(crate) method: String,
    pub(crate) url: String,
    pub(crate) headers: HashMap<String, String>,
    pub(crate) body: Vec<u8>,
}

/// 找到头部与正文的分界（首个空行）。返回 head 结束位置与 body 起始位置。
fn split_head_body(bytes: &[u8]) -> (usize, usize) {
    let mut pos = 0;
    while pos < bytes.len() {
        let line_start = pos;
        let mut line_end = pos;
        while line_end < bytes.len() && bytes[line_end] != b'\n' {
            line_end += 1;
        }
        let content_end = if line_end > line_start && bytes[line_end - 1] == b'\r' {
            line_end - 1
        } else {
            line_end
        };
        if content_end == line_start {
            let body_start = if line_end < bytes.len() {
                line_end + 1
            } else {
                line_end
            };
            return (line_start, body_start);
        }
        pos = if line_end < bytes.len() {
            line_end + 1
        } else {
            line_end
        };
    }
    (bytes.len(), bytes.len())
}

pub(crate) fn parse(template: &str) -> Result<ParsedRequest, String> {
    let bytes = template.as_bytes();
    let (head_end, body_start) = split_head_body(bytes);
    let head = &template[..head_end];
    let body = bytes[body_start..].to_vec();

    let mut lines = head.lines();
    let request_line = lines
        .next()
        .ok_or_else(|| "模板为空：缺少请求行".to_string())?;
    let mut tokens = request_line.split_whitespace();
    let method = tokens.next().ok_or_else(|| "请求行缺少方法".to_string())?;
    let url = tokens.next().ok_or_else(|| "请求行缺少 URL".to_string())?;
    if let Some(version) = tokens.next() {
        if !version.starts_with("HTTP/") {
            return Err(format!("请求行格式无效：意外的第三个字段 {version}"));
        }
    }
    if tokens.next().is_some() {
        return Err("请求行格式无效：字段过多".to_string());
    }
    reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|_| format!("请求方法无效: {method}"))?;
    let parsed_url = reqwest::Url::parse(url).map_err(|error| format!("URL 无效: {error}"))?;
    if parsed_url.scheme() != "http" && parsed_url.scheme() != "https" {
        return Err("URL 必须是 http(s) 绝对地址".to_string());
    }
    if parsed_url.host_str().is_none() {
        return Err("URL 缺少主机名".to_string());
    }

    let mut headers = HashMap::new();
    let mut seen: HashSet<String> = HashSet::new();
    for line in lines {
        if line.trim().is_empty() {
            break;
        }
        if line.starts_with(' ') || line.starts_with('\t') {
            return Err("不支持折行请求头".to_string());
        }
        let Some((name, value)) = line.split_once(':') else {
            return Err(format!("请求头格式无效（缺少冒号）: {line}"));
        };
        let name = name.trim();
        let value = value.trim();
        if name.is_empty() {
            return Err("请求头名称不能为空".to_string());
        }
        reqwest::header::HeaderName::from_bytes(name.as_bytes())
            .map_err(|_| format!("请求头名称无效: {name}"))?;
        let lower = name.to_ascii_lowercase();
        if !seen.insert(lower) {
            return Err(format!("重复请求头: {name}"));
        }
        headers.insert(name.to_string(), value.to_string());
    }

    Ok(ParsedRequest {
        method: method.to_string(),
        url: url.to_string(),
        headers,
        body,
    })
}

pub(crate) fn to_execution_json(parsed: &ParsedRequest, set_connection: bool) -> Value {
    let mut headers = parsed.headers.clone();
    if set_connection {
        headers.insert("Connection".to_string(), "close".to_string());
    }
    json!({
        "method": parsed.method,
        "url": parsed.url,
        "headers": headers,
        "body": "",
        "body_base64": STANDARD.encode(&parsed.body),
    })
}
