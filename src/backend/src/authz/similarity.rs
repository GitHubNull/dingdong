//! 内容类型路由的相似度引擎：对标 repeaterManger SimilarityEngine。
//! JSON/XML 树形比对、HTML/TEXT Jaccard 3-gram、BINARY 长度比；解析失败降级 Jaccard。

mod json;
mod text;
mod xml;

use super::noise_filter;

/// 内容类型探测结果。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ContentKind {
    Json,
    Xml,
    Html,
    Text,
    Binary,
}

/// 结合 HTTP Content-Type 头计算相似度；不可计算时返回 -1（二进制除外）。
/// 对标 Java 版 byte[] 入口：二进制直接长度比，文本先转 UTF-8 再路由。
pub fn similarity(data_a: &[u8], data_b: &[u8], content_type: Option<&str>) -> f64 {
    if data_a.is_empty() && data_b.is_empty() {
        return 1.0;
    }
    if data_a.is_empty() || data_b.is_empty() {
        return 0.0;
    }
    if data_a == data_b {
        return 1.0;
    }
    let text_a = String::from_utf8_lossy(data_a);
    let kind = detect(content_type, &text_a);
    if kind == ContentKind::Binary {
        return binary_similarity(data_a, data_b);
    }
    let text_b = String::from_utf8_lossy(data_b);
    compute_by_kind(&text_a, &text_b, kind)
}

/// 按内容类型路由到具体算法（JSON 失败降级 Jaccard）。
fn compute_by_kind(a: &str, b: &str, kind: ContentKind) -> f64 {
    match kind {
        ContentKind::Json => json::similarity(a, b).unwrap_or_else(|| text::jaccard(a, b)),
        ContentKind::Xml => xml::similarity(a, b).unwrap_or_else(|| text::jaccard(a, b)),
        ContentKind::Html | ContentKind::Text => text::jaccard(a, b),
        ContentKind::Binary => binary_similarity(a.as_bytes(), b.as_bytes()),
    }
}

/// 内容类型探测：header 优先，内容嗅探降级。
pub(crate) fn detect(content_type: Option<&str>, body_sample: &str) -> ContentKind {
    if let Some(header) = content_type {
        let lowered = header.to_ascii_lowercase();
        if lowered.contains("json") {
            return ContentKind::Json;
        }
        if lowered.contains("xml") {
            return ContentKind::Xml;
        }
        if lowered.contains("html") {
            return ContentKind::Html;
        }
        if lowered.starts_with("text/") {
            return ContentKind::Text;
        }
        // 已知二进制类型直接判定
        if lowered.starts_with("image/")
            || lowered.starts_with("audio/")
            || lowered.starts_with("video/")
            || lowered.contains("octet-stream")
            || lowered.contains("zip")
            || lowered.contains("pdf")
        {
            return ContentKind::Binary;
        }
    }
    sniff(body_sample)
}

/// 从内容嗅探类型：首非空白字符与关键字。
fn sniff(text: &str) -> ContentKind {
    let trimmed = text.trim_start();
    if trimmed.starts_with('{') || trimmed.starts_with('[') {
        return ContentKind::Json;
    }
    let lowered = trimmed.to_ascii_lowercase();
    if lowered.starts_with("<html") || lowered.starts_with("<!doctype") {
        return ContentKind::Html;
    }
    if trimmed.starts_with("<?xml") || (trimmed.starts_with('<') && trimmed.contains('>')) {
        return ContentKind::Xml;
    }
    // 不可打印字符占比高视为二进制
    let sample: Vec<char> = trimmed.chars().take(512).collect();
    if sample.is_empty() {
        return ContentKind::Text;
    }
    let suspicious = sample
        .iter()
        .filter(|c| {
            **c == '\u{fffd}' || (c.is_control() && **c != '\n' && **c != '\r' && **c != '\t')
        })
        .count();
    if suspicious * 4 > sample.len() {
        return ContentKind::Binary;
    }
    ContentKind::Text
}

/// 二进制粗略相似度：字节长度比 min/max。
fn binary_similarity(a: &[u8], b: &[u8]) -> f64 {
    let max = a.len().max(b.len());
    if max == 0 {
        return 1.0;
    }
    a.len().min(b.len()) as f64 / max as f64
}

/// 对外暴露的归一化入口（供 JSON/XML 叶子值使用）。
pub(crate) fn normalize_noise(text: &str) -> String {
    noise_filter::normalize(text)
}
