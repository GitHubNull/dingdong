//! 引擎边界报文：挂点与引擎之间的唯一数据形状，引擎不依赖 proxy/replay 类型。

use std::collections::BTreeMap;

use super::model::Direction;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HookMessage {
    pub direction: Direction,
    pub method: String,
    pub url: String,
    /// 响应状态码；请求方向为 0。
    pub status_code: u16,
    pub headers: BTreeMap<String, String>,
    pub body: Vec<u8>,
    pub content_type: String,
}

impl HookMessage {
    pub fn request(
        method: impl Into<String>,
        url: impl Into<String>,
        headers: BTreeMap<String, String>,
        body: Vec<u8>,
    ) -> Self {
        let content_type = lookup_header(&headers, "content-type").unwrap_or_default();
        Self {
            direction: Direction::Request,
            method: method.into(),
            url: url.into(),
            status_code: 0,
            headers,
            body,
            content_type,
        }
    }

    pub fn response(
        status_code: u16,
        headers: BTreeMap<String, String>,
        body: Vec<u8>,
        request_method: impl Into<String>,
        request_url: impl Into<String>,
    ) -> Self {
        let content_type = lookup_header(&headers, "content-type").unwrap_or_default();
        Self {
            direction: Direction::Response,
            method: request_method.into(),
            url: request_url.into(),
            status_code,
            headers,
            body,
            content_type,
        }
    }
}

/// 大小写不敏感读取头（headers 键以原样存储）。
pub fn lookup_header(headers: &BTreeMap<String, String>, name: &str) -> Option<String> {
    if let Some(value) = headers.get(name) {
        return Some(value.clone());
    }
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.clone())
}

/// 大小写不敏感写入头：命中已有键（任意大小写）则原键覆盖，否则按给定名新增。
pub fn set_header(headers: &mut BTreeMap<String, String>, name: &str, value: String) {
    let existing = headers
        .keys()
        .find(|key| key.eq_ignore_ascii_case(name))
        .cloned();
    match existing {
        Some(key) => {
            headers.insert(key, value);
        }
        None => {
            headers.insert(name.to_string(), value);
        }
    }
}
